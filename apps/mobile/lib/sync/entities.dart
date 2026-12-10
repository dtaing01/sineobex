import '../patients/match_constants.dart' show estimateRange;
import '../patients/recognisable.dart';
import 'canonical_json.dart';

/// The entity registry on the phone (phase 3 design 2.9-1): per kind of synced record, the API's
/// value schemas, the records a change names, the fields a create sets, its outbox category and
/// whether it waits for the clock check.
///
/// services/api/src/sync/entities/ holds the server's registry. The two are pinned to each other by
/// packages/contract/test-vectors/sync-values.json (entities_test.dart): the same values are valid,
/// an invalid one fails at the same Zod issue paths or breaks the same named rule, and each valid
/// change names the same parents. The phone checks a value before it enters the outbox, because a
/// value the server refuses can only come back as a rejection the worker must fix.

const entityEncounter = 'encounter';
const entityNote = 'encounter_note';
const entityAudit = 'audit';
const entityPatient = 'patient';
const entityAlias = 'patient_alias';
const entityAllergy = 'patient_allergy';
const entityConsent = 'patient_consent';
const entityProblem = 'problem';
const entityProblemNote = 'problem_note';
const entityIdLink = 'id_link';
const entitySignoff = 'note_signoff';
const entityAddendum = 'note_addendum';
const entityCorrection = 'note_correction';
const entityReferral = 'referral';

/// Phase 5's flag change (design 4.5, 6.2): a patient's flag set or cleared, with a reason, created
/// once and marked entered in error at most once.
const entityFlagChange = 'patient_flag_change';

/// Phase 6's order (design 4.3, 6.1): an item given or a test done at a visit, created once and voided
/// at most once.
const entityOrder = 'encounter_order';

/// Phase 6's patient alert (design 4.4, 6.2): a concern shown on a patient's chart, created once and
/// ended at most once.
const entityPatientAlert = 'patient_alert';

/// How two values for one field are reconciled on the server (design 2.4).
enum FieldClass { draft, keepBoth, identity, status, setOnce }

/// A record a change names, which must be on the server (or held with it) before the change applies.
typedef ParentRef = ({String entity, String id});

// ------------------------------------------------------------------------------------------------
// Value schemas: Zod's rules, as far as the API's schemas use them
// ------------------------------------------------------------------------------------------------

/// What a value broke: Zod issue paths ('' for the value itself, `consent.reason` inside it).
class ValueIssues {
  final _paths = <String>{};
  int _aborts = 0;

  /// Where the value failed, as the API's `details.problems[].path` names it.
  Set<String> get paths => {..._paths};
  bool get ok => _paths.isEmpty;

  /// [abort]: a wrong type or an unknown choice, after which Zod runs no refinement of the object
  /// around it. Length, format and refinement issues let those run.
  void add(String path, {bool abort = false}) {
    _paths.add(path);
    if (abort) _aborts++;
  }
}

typedef _Schema = void Function(Object? value, String path, ValueIssues issues);

String _at(String path, String key) => path.isEmpty ? key : '$path.$key';

_Schema _string({int min = 0, int? max, RegExp? pattern, List<bool Function(String)> refine = const []}) =>
    (v, path, issues) {
      if (v is! String) return issues.add(path, abort: true);
      // In code points, as Zod 4 counts a string's length: an astral character is one, where
      // [String.length] counts two, so a reason of two such characters, which the server refuses as
      // too short, would otherwise be queued and stay refused on the phone (D51; review finding MR-1).
      final length = v.runes.length;
      if (length < min || (max != null && length > max)) issues.add(path);
      if (pattern != null && !pattern.hasMatch(v)) issues.add(path);
      for (final ok in refine) {
        if (!ok(v)) issues.add(path);
      }
    };

/// Strings are validated, never trimmed (review finding 21): an untrimmed one is refused. Trimmed as
/// Dart trims, U+0085 (next line) included, which the server's check takes as whitespace too
/// (records.ts untrimmed).
_Schema _trimmed(int min, int max) => _string(min: min, max: max, refine: [(s) => s == s.trim()]);

_Schema _oneOf(Set<Object> values) => (v, path, issues) {
  if (v == null || !values.contains(v)) issues.add(path, abort: true);
};

void _bool(Object? v, String path, ValueIssues issues) {
  if (v is! bool) issues.add(path, abort: true);
}

_Schema _number({num? min, num? max, bool integer = false}) => (v, path, issues) {
  if (v is! num || !v.isFinite || (integer && v != v.truncate())) return issues.add(path, abort: true);
  if ((min != null && v < min) || (max != null && v > max)) issues.add(path);
};

_Schema _nullable(_Schema s) => (v, path, issues) {
  if (v != null) s(v, path, issues);
};

typedef _Field = ({_Schema schema, bool optional, bool missingAborts});
_Field _req(_Schema s) => (schema: s, optional: false, missingAborts: true);
_Field _opt(_Schema s) => (schema: s, optional: true, missingAborts: false);

/// A key that must hold a value of any kind (the API's JsonValue): Zod passes a missing one to the
/// schema, whose refinement refuses it, so the object's own refinement still runs.
_Field _present(_Schema s) => (schema: s, optional: false, missingAborts: false);

/// A strict object: an unknown key is an issue on the object itself. Its refinement runs unless a
/// field had the wrong type, as Zod 4 does.
_Schema _object(
  Map<String, _Field> fields, {
  void Function(Map<String, Object?> v, String path, ValueIssues issues)? refine,
}) => (v, path, issues) {
  if (v is! Map<String, Object?>) return issues.add(path, abort: true);
  final aborts = issues._aborts;
  for (final MapEntry(key: name, value: f) in fields.entries) {
    if (v.containsKey(name)) {
      f.schema(v[name], _at(path, name), issues);
    } else if (!f.optional) {
      issues.add(_at(path, name), abort: f.missingAborts);
    }
  }
  if (v.keys.any((k) => !fields.containsKey(k))) issues.add(path);
  if (refine != null && issues._aborts == aborts) refine(v, path, issues);
};

/// Zod's discriminated union: an unknown discriminator is an issue at its key.
_Schema _union(String key, Map<String, _Schema> options) => (v, path, issues) {
  if (v is! Map<String, Object?>) return issues.add(path, abort: true);
  final option = options[v[key]];
  if (option == null) return issues.add(_at(path, key), abort: true);
  option(v, path, issues);
};

/// An array, with Zod's length checks and a refinement of the whole that runs unless an item had
/// the wrong type.
_Schema _array(_Schema item, {int min = 0, required int max, bool Function(List<Object?> v)? refine}) =>
    (v, path, issues) {
      if (v is! List<Object?>) return issues.add(path, abort: true);
      final aborts = issues._aborts;
      if (v.length < min || v.length > max) issues.add(path);
      for (final (i, x) in v.indexed) {
        item(x, _at(path, '$i'), issues);
      }
      if (refine != null && issues._aborts == aborts && !refine(v)) issues.add(path);
    };

/// Zod 4's `z.string().uuid()`: RFC 9562 versions 1 to 8, either case, or the nil and max IDs.
final uuidPattern = RegExp(
  r'^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}'
  r'|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$',
);
bool isUuid(Object? v) => v is String && uuidPattern.hasMatch(v);
final _uuid = _string(pattern: uuidPattern);

/// A real calendar date, YYYY-MM-DD. The API's Date.UTC reads years 0 to 99 as 1900 to 1999, so it
/// refuses them; so does this, or the phone would queue a change the server is sure to refuse.
bool isRealDate(String s) {
  final m = RegExp(r'^(\d{4})-(\d{2})-(\d{2})$').firstMatch(s);
  if (m == null) return false;
  final (y, mo, d) = (int.parse(m[1]!), int.parse(m[2]!), int.parse(m[3]!));
  if (y < 100) return false;
  final date = DateTime.utc(y, mo, d);
  return date.year == y && date.month == mo && date.day == d;
}

final _isoDate = _string(pattern: RegExp(r'^\d{4}-\d{2}-\d{2}$'), refine: [isRealDate]);
final _languageTag = _string(pattern: RegExp(r'^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$'));
final _scriptVersion = _string(pattern: RegExp(r'^[a-z0-9_.-]{1,40}$'));
final _name80 = _trimmed(1, 80);
final _text200 = _trimmed(1, 200);

/// The routes' shared Reason trims (a transform), so sync values use this.
final _syncReason = _trimmed(3, 300);

/// Earliest birth date and year stored (patients_birth checks in 0009).
const birthMinDate = '1900-01-01';
const birthMinYear = 1900;

final _legalName = _object(
  {'given': _req(_nullable(_name80)), 'family': _req(_nullable(_name80))},
  refine: (v, path, issues) {
    if (v['given'] == null && v['family'] == null) issues.add(path);
  },
);

final _birth = _union('precision', {
  'day': _object({
    'precision': _req(_oneOf({'day'})),
    'date': _req(
      _string(pattern: RegExp(r'^\d{4}-\d{2}-\d{2}$'), refine: [isRealDate, (d) => d.compareTo(birthMinDate) >= 0]),
    ),
  }),
  'year': _object({
    'precision': _req(_oneOf({'year'})),
    'year': _req(_number(integer: true, min: birthMinYear)),
  }),
  'estimated': _object({
    'precision': _req(_oneOf({'estimated'})),
    'year': _req(_number(integer: true, min: birthMinYear)),
  }),
});

// PLAN-OPEN: living situation options (design 14.1, #2): the ten of 11.4 until the Google Doc
// Contents tab confirms them. The API's values.ts holds the same list.
const livingSituations = {
  'unsheltered',
  'vehicle',
  'emergency_shelter',
  'transitional_housing',
  'couch_surfing',
  'hotel_motel',
  'housed',
  'institution',
  'unknown',
  'other',
};

final _livingSituation = _object({'kind': _req(_oneOf(livingSituations)), 'other': _opt(_text200)});

void _reasonRequired(Map<String, Object?> v, String path, ValueIssues issues) {
  final decision = v['decision'];
  if ((decision == 'unable' || decision == 'not_offered') && !v.containsKey('reason')) {
    issues.add(_at(path, 'reason'));
  }
}

const _methods = {'verbal', 'written', 'not_applicable'};
const _noticeDecisions = {'acknowledged', 'declined', 'unable', 'not_offered'};

final _registrationConsent = _object({
  'id': _req(_uuid),
  'decision': _req(_oneOf({'given', 'unable'})),
  'method': _req(_oneOf(_methods)),
  'reason': _opt(_syncReason),
  'scriptVersion': _req(_scriptVersion),
  'language': _req(_languageTag),
}, refine: _reasonRequired);

final _privacyNotice = _object({
  'id': _req(_uuid),
  'decision': _req(_oneOf(_noticeDecisions)),
  'reason': _opt(_syncReason),
}, refine: _reasonRequired);

final _matchCheck = _object({
  'checkId': _req(_uuid),
  'where': _req(_oneOf({'phone', 'server', 'both'})),
  'indexVersion': _req(_nullable(_string(max: 40))),
  'shown': _req(_array(_uuid, max: 10)),
  'dismissed': _req(_array(_uuid, max: 10)),
});

const allergyScreens = {'not_asked', 'none_known'};
const idCardChoices = {'not_asked', 'wants', 'declined'};

/// A patient's settable fields and their schemas (FIELD_SCHEMAS.patient in the API).
final Map<String, _Schema> _patientFields = {
  'preferredName': _nullable(_name80),
  'visualDescriptor': _nullable(_text200),
  'livingSituation': _nullable(_livingSituation),
  'usualArea': _nullable(_text200),
  'preferredLanguage': _nullable(_languageTag),
  'allergyScreen': _oneOf(allergyScreens),
  'idCardChoice': _oneOf(idCardChoices),
  'legalName': _nullable(_legalName),
  'birth': _nullable(_birth),
};

/// The fields an intake sets on the server, in its order, and their defaults.
const patientFieldNames = [
  'preferredName',
  'legalName',
  'visualDescriptor',
  'birth',
  'livingSituation',
  'usualArea',
  'preferredLanguage',
  'allergyScreen',
  'idCardChoice',
];

/// Legal name and birth: changed by an admin's correction, filled by anyone who saw them (D26).
const identityFields = {'legalName', 'birth'};

final _patientCreate = _object({
  for (final name in patientFieldNames) name: _opt(_patientFields[name]!),
  'consent': _req(_registrationConsent),
  'privacyNotice': _req(_privacyNotice),
  'matchCheck': _opt(_matchCheck),
});

final _aliasCreate = _object({'patientId': _req(_uuid), 'alias': _req(_trimmed(1, 60))});

const allergyCategories = {'drug', 'food', 'environment', 'other', 'unknown'};
const allergySeverities = {'mild', 'moderate', 'severe', 'unknown'};

final _allergyCreate = _object({
  'patientId': _req(_uuid),
  'substance': _req(_trimmed(1, 120)),
  'category': _opt(_oneOf(allergyCategories)),
  'reaction': _opt(_nullable(_text200)),
  'severity': _opt(_oneOf(allergySeverities)),
  'encounterId': _opt(_nullable(_uuid)),
});

_Schema _consentOf(String kind, Set<String> decisions) => _object({
  'patientId': _req(_uuid),
  'kind': _req(_oneOf({kind})),
  'decision': _req(_oneOf(decisions)),
  'method': _req(_oneOf(_methods)),
  'scriptVersion': _req(_scriptVersion),
  'language': _req(_languageTag),
  'reason': _opt(_syncReason),
}, refine: _reasonRequired);

final _consentCreate = _union('kind', {
  'care_and_record': _consentOf('care_and_record', {'given', 'unable'}),
  'privacy_notice': _consentOf('privacy_notice', _noticeDecisions),
});

/// ICD-10-CM, checked by shape only, so a code-set update never becomes a sync rejection (9.5).
final icd10cmCode = RegExp(r'^[A-Z][0-9][0-9A-Z](\.[0-9A-Z]{1,4})?$');

final _problemCode = _object({
  'system': _req(_oneOf({'icd10cm'})),
  'code': _req(_string(pattern: icd10cmCode)),
  'display': _opt(_trimmed(1, 300)),
});

final _problemCreate = _object(
  {
    'patientId': _req(_uuid),
    'title': _req(_text200),
    'code': _opt(_nullable(_problemCode)),
    'status': _req(_oneOf({'new', 'ongoing'})),
    'sensitive': _opt(_bool),
    'encounterId': _opt(_nullable(_uuid)),
    'onsetDate': _opt(_nullable(_isoDate)),
    'recurrenceOf': _opt(_uuid),
    'resolvedInErrorOf': _opt(_uuid),
  },
  refine: (v, path, issues) {
    if (v.containsKey('recurrenceOf') && v.containsKey('resolvedInErrorOf')) {
      issues.add(_at(path, 'resolvedInErrorOf'));
    }
  },
);

const problemStatuses = ['new', 'ongoing', 'resolved'];

final _problemStatus = _object({
  'status': _req(_oneOf(problemStatuses.toSet())),
  'encounterId': _req(_nullable(_uuid)),
});

final _problemNoteCreate = _object({
  'problemId': _req(_uuid),
  'text': _req(_trimmed(1, 4000)),
  'encounterId': _opt(_nullable(_uuid)),
});

const idLinkReasons = {'first_card', 'lost', 'damaged', 'stolen', 'patient_request', 'other'};

final _idLinkCreate = _object({
  'patientId': _req(_uuid),
  'token': _req(_string(pattern: RegExp(r'^[A-Za-z0-9_-]{22}$'))),
  'replacesLinkId': _req(_nullable(_uuid)),
  'reason': _req(_oneOf(idLinkReasons)),
});

/// Alias removal, allergy, problem, referral or flag change entered in error: set once, with a
/// reason.
final _retraction = _object({'reason': _req(_syncReason)});

/// Most patients one offline audit entry may list: Show more displays up to SEARCH_MAX (50).
const auditMaxPatients = 50;

const auditActions = {
  'patient.viewed',
  'patient.searched',
  'patient.match_checked',
  'id_link.copied',
  'encounter.viewed',
  'note.viewed',
  // Phase 4 (lifecycle 4.8, 10.1): both screens show patients' details offline. The handoff's
  // export is an online route's own event, never an offline one.
  'ems_handoff.shown',
  'notes_to_finish.viewed',
};

// PLAN-OPEN: search terms in the audit log (design 14.1, #9, for counsel). Never stored: an entry
// carries which patients a search showed and the criteria used, never the text (D41).
final _auditAppend = _object({
  'action': _req(_oneOf(auditActions)),
  'entity': _opt(_string(pattern: RegExp(r'^[a-z_]{1,40}$'))),
  'entityId': _opt(_uuid),
  'patientId': _opt(_uuid),
  'patientIds': _opt(_array(_uuid, max: auditMaxPatients)),
  'resultCount': _opt(_number(integer: true, min: 0, max: 100000)),
  'criteria': _opt(_array(_oneOf({'name', 'birth_full', 'birth_year', 'descriptor'}), max: 4)),
  'source': _opt(_oneOf({'team_index', 'cache', 'local', 'server'})),
  'checkId': _opt(_uuid),
});

// Phase 2's values (services/api/src/sync/records.ts).

final _location = _object({
  'lat': _req(_number(min: -90, max: 90)),
  'lng': _req(_number(min: -180, max: 180)),
  'accuracyM': _opt(_number(min: 0, max: 100000)),
});

final _encounterKind = _oneOf({'medical', 'non_medical'});

/// The place typed by hand (PRD main 378) and the assessment written on the summary screen (433).
final _locationText = _nullable(_trimmed(1, 200));
final _summary = _nullable(_trimmed(1, 4000));

final _encounterCreate = _object({
  'kind': _req(_encounterKind),
  'patientId': _opt(_nullable(_uuid)),
  'location': _opt(_nullable(_location)),
  'locationText': _opt(_locationText),
});

/// A note data path (`vitals.temp_c`), as the API's DATA_PATH.
final dataPathPattern = RegExp(r'^[a-z][a-zA-Z0-9_]{0,60}(\.[a-z][a-zA-Z0-9_]{0,60}){0,3}$');

/// The most data fields one note may have (MAX_NOTE_FIELDS in the API).
const maxNoteFields = 1000;

void _jsonValue(Object? v, String path, ValueIssues issues) {
  if (storableProblem(v) != null) issues.add(path);
}

final _noteCreate = _object({
  'encounterId': _req(_uuid),
  'noteTypeKey': _req(_string(pattern: RegExp(r'^[a-z][a-z0-9_]{1,60}$'))),
  'noteTypeVersion': _opt(_nullable(_number(integer: true, min: 1))),
  'data': _opt((v, path, issues) {
    if (v is! Map<String, Object?>) return issues.add(path, abort: true);
    for (final MapEntry(:key, :value) in v.entries) {
      if (!dataPathPattern.hasMatch(key)) issues.add(_at(path, key));
      _jsonValue(value, _at(path, key), issues);
    }
    if (v.length > maxNoteFields) issues.add(path);
  }),
});

/// A note's status from the phone: `draft`, the reopen (lifecycle 4.4). A note is finished only by a
/// sign-off; the API keeps an old build's `completed` in history, and this build never sends one.
final _noteStatus = _oneOf({'draft'});

/// The largest version a change may name (MAX_VERSION in the API, Postgres `integer`).
const maxVersion = 2147483647;

/// The credentials a membership holds (CREDENTIALS in services/api/src/auth/permissions.ts).
const credentials = {'attending', 'resident', 'np', 'pa', 'student', 'chw', 'none'};

final _credential = _nullable(_oneOf(credentials));

/// Which wording a signer was shown (lifecycle 3.5): `sign-2026-11`.
final _statementVersion = _string(pattern: RegExp(r'^[a-z0-9_.-]{1,40}$'));

// Phase 4's records (services/api/src/sync/entities/values.ts, lifecycle 4.6 and 4.7).

/// A sign-off: what the person asked for, the hash of the note as they saw it, the credential their
/// saved profile showed, and the wording they were shown. A `complete` signs nothing, so it claims
/// no credential.
final _signoffCreate = _object(
  {
    'noteId': _req(_uuid),
    'act': _req(_oneOf({'complete', 'sign'})),
    'contentHash': _req(_string(pattern: RegExp(r'^[0-9a-f]{64}$'))),
    'claimedCredential': _req(_credential),
    'statementVersion': _req(_statementVersion),
  },
  refine: (v, path, issues) {
    if (v['act'] != 'sign' && v['claimedCredential'] != null) issues.add(_at(path, 'claimedCredential'));
  },
);

/// An addendum below a note of the visit, or below the visit itself when it names no note.
/// `signoffId` is the phone's own sign-off of that note while it waits, named so the addendum waits
/// behind it.
final _addendumCreate = _object({
  'encounterId': _req(_uuid),
  'noteId': _req(_nullable(_uuid)),
  'text': _req(_trimmed(1, 4000)),
  'signoffId': _req(_nullable(_uuid)),
});

/// Answers one correction changes together (MAX_CORRECTION_CHANGES in the API).
const maxCorrectionChanges = 10;

/// A note's answer named as a field, `data.<path>` (AnswerField in the API).
bool isAnswerField(String field) => field.startsWith('data.') && dataPathPattern.hasMatch(field.substring(5));

final _correctionChange = _object({
  'field': _req(_string(refine: [isAnswerField])),
  'newValue': _present(_jsonValue),
  'baseVersion': _req(_number(integer: true, min: 0, max: maxVersion)),
});

/// A correction of a finished note, or a patient's amendment request: one reason, one to ten answers
/// changed together, each with the version the person was looking at. Only a request is declined.
final _correctionCreate = _object(
  {
    'noteId': _req(_uuid),
    'changes': _req(
      _array(
        _correctionChange,
        min: 1,
        max: maxCorrectionChanges,
        refine: (changes) => {for (final c in changes) (c! as Map<String, Object?>)['field']}.length == changes.length,
      ),
    ),
    'reason': _req(_trimmed(3, 500)),
    'requestedByPatient': _req(_bool),
    'declined': _req(_bool),
    'claimedCredential': _req(_credential),
    'signoffId': _req(_nullable(_uuid)),
  },
  refine: (v, path, issues) {
    if (v['declined'] == true && v['requestedByPatient'] != true) issues.add(_at(path, 'declined'));
  },
);

/// A referral: a date and free-text details, nothing else in V1 (PRD main 113, 507), and the visit it
/// was made at or null.
final _referralCreate = _object({
  'patientId': _req(_uuid),
  'referredOn': _req(_isoDate),
  'details': _req(_trimmed(1, 2000)),
  'encounterId': _req(_nullable(_uuid)),
});

// Phase 5's flag change (services/api/src/sync/entities/values.ts, design 4.5 and 6.2).

/// A patient's flag set or cleared: one of the team's flags, and why. The reason's bounds are no
/// part of the schema: a change the schema refuses stays on the phone for good (D51), so a reason
/// [flagReasonInvalid] refuses is answered by name (`reason_invalid`). The store refuses one before
/// it is queued, and the server's refusal is settled by Change the reason.
final _flagChangeCreate = _object({
  'patientId': _req(_uuid),
  'flagId': _req(_uuid),
  'action': _req(_oneOf({'set', 'clear'})),
  'reason': _req(_string()),
});

/// Longest reason a flag change takes, in code points, as the database counts it (0024).
const flagReasonMax = 500;

/// `reason_invalid`: a flag change's reason is not trimmed, or holds no character or more than
/// [flagReasonMax]. Counted in code points, as the server counts them (`[...reason]`): an astral
/// character is one, where [String.length] would count it twice.
bool flagReasonInvalid(String reason) =>
    reason != reason.trim() || reason.isEmpty || reason.runes.length > flagReasonMax;

// Phase 6's order and patient alert (services/api/src/sync/entities/values.ts, design 6.1 and 6.2).

/// Most of an item one order gives, in its unit (OrderCreate's quantity).
const orderMaxQuantity = 999;

/// Most allergies one override names (OVERRIDE_MAX_ALLERGIES in the API, 0029's check).
const overrideMaxAllergies = 30;

/// Where a line came from: chosen by hand, suggested by a bundle, or by a field supply map.
const orderSources = {'manual', 'bundle', 'mapping'};

final _presetVersion = _number(integer: true, min: 1, max: maxVersion);

/// Giving an item past an allergy the phone matched: the allergies, each once, whatever the case its ID
/// is written in, as the database reads an ID, and why.
final _allergyOverride = _object({
  'allergyIds': _req(
    _array(
      _uuid,
      min: 1,
      max: overrideMaxAllergies,
      refine: (ids) => {for (final id in ids) (id! as String).toLowerCase()}.length == ids.length,
    ),
  ),
  'reason': _req(_syncReason),
});

/// An item given or a test done at a visit: the item and the version the phone held, how many in its
/// unit, the bag (null is team stock) and the outing the phone chose, where a suggested line came from,
/// and what the person recorded with it. Every key is sent, null where it says nothing, so its hash
/// reads one way. A bundle comes with its version and a map with its note, each both or neither. A lab
/// result left empty is none given. What needs the team's presets (the item, the bag, the result, the
/// note) is the server's entity rule.
final _orderCreate = _object(
  {
    'encounterId': _req(_uuid),
    'itemId': _req(_uuid),
    'itemVersion': _req(_presetVersion),
    'quantity': _req(_number(integer: true, min: 1, max: orderMaxQuantity)),
    'locationId': _req(_nullable(_uuid)),
    'outingId': _req(_nullable(_uuid)),
    'source': _req(_oneOf(orderSources)),
    'bundleId': _req(_nullable(_uuid)),
    'bundleVersion': _req(_nullable(_presetVersion)),
    'mapId': _req(_nullable(_uuid)),
    'noteId': _req(_nullable(_uuid)),
    'labResult': _req(_nullable(_trimmed(0, 120))),
    'lot': _req(_nullable(_trimmed(1, 40))),
    'expiry': _req(_nullable(_isoDate)),
    'allergyOverride': _req(_nullable(_allergyOverride)),
  },
  refine: (v, path, issues) {
    if ((v['bundleId'] == null) != (v['bundleVersion'] == null)) issues.add(_at(path, 'bundleVersion'));
    if ((v['mapId'] == null) != (v['noteId'] == null)) issues.add(_at(path, 'noteId'));
  },
);

/// What a patient alert is about (PATIENT_ALERT_KINDS in the API).
const patientAlertKinds = {'safety', 'clinical', 'other'};

/// A patient's alert: its kind, a short line, and whether it is read as a sensitive note is. Always
/// sent whole: no key has a default, so a phone that left one out is refused rather than showing the
/// alert to every reader.
final _patientAlertCreate = _object({
  'patientId': _req(_uuid),
  'kind': _req(_oneOf(patientAlertKinds)),
  'text': _req(_text200),
  'sensitive': _req(_bool),
});

// ------------------------------------------------------------------------------------------------
// Rules a value breaks on its own (values.ts valueProblem)
// ------------------------------------------------------------------------------------------------

/// A date after [today] (YYYY-MM-DD, the server's date) plus one day: a phone a time zone ahead may
/// already be on tomorrow.
bool _afterTomorrow(String date, String today) {
  final limit = DateTime.parse('${today}T00:00:00Z').add(const Duration(days: 1));
  return date.compareTo(limit.toIso8601String().substring(0, 10)) > 0;
}

/// `birth_in_future`: a date after [today] plus one day, or a year after this one.
String? birthProblem(Object? birth, String today) {
  if (birth is! Map<String, Object?>) return null;
  if (birth['precision'] == 'day') return _afterTomorrow(birth['date']! as String, today) ? 'birth_in_future' : null;
  return (birth['year']! as num) > int.parse(today.substring(0, 4)) ? 'birth_in_future' : null;
}

/// `referral_in_future`: a referral dated after [today] plus one day (lifecycle 4.7).
String? referralProblem(Map<String, Object?> referral, String today) =>
    _afterTomorrow(referral['referredOn']! as String, today) ? 'referral_in_future' : null;

/// `living_other_text`: the text goes with Other and only with Other.
String? livingProblem(Object? living) {
  if (living is! Map<String, Object?>) return null;
  return (living['kind'] == 'other') == living.containsKey('other') ? null : 'living_other_text';
}

// ------------------------------------------------------------------------------------------------
// The registry
// ------------------------------------------------------------------------------------------------

/// The rules of one kind of synced record.
class EntityRules {
  const EntityRules._({
    required this.entity,
    required this.category,
    required this.pausesWithClock,
    required this.patientSide,
    required this._create,
    required this._fields,
    required this._permission,
    required this._parents,
    this._parentsOfSet,
    this._patientVia,
    this._createdFields,
    this._attributes,
    this._initialStatus,
  });

  final String entity;

  /// The outbox category (module 9's unsynced summary): `patients` for a patient and everything
  /// that registers or identifies them, `problems` for the problem list.
  final String category;

  /// Waits while the clock check fails (D35): what device time decides (problems, notes, ID links,
  /// encounters). Registering the person in front of you never waits for it.
  final bool pausesWithClock;

  /// About one patient (`records.patient_id`), and kept on the phone by that patient's scopes and
  /// local work (design 2.9-6).
  final bool patientSide;

  final _Schema _create;
  final Map<String, (_Schema, FieldClass)> _fields;
  final String Function(String op, String? field) _permission;
  final List<ParentRef> Function(Map<String, Object?> v) _parents;
  final List<ParentRef> Function(String field, Object? v)? _parentsOfSet;
  final ParentRef? Function(Map<String, Object?> v)? _patientVia;
  final Map<String, Object?> Function(Map<String, Object?> v)? _createdFields;
  final Map<String, Object?> Function(Map<String, Object?> v)? _attributes;
  final String Function(Map<String, Object?> v)? _initialStatus;

  /// Where a create's value breaks its schema; empty when it is valid.
  Set<String> createIssues(Object? value) {
    final issues = ValueIssues();
    _create(value, '', issues);
    return issues.paths;
  }

  /// Whether [field] can be set at all.
  bool settable(String field) => _schemaOf(field) != null;

  (_Schema, FieldClass)? _schemaOf(String field) {
    if (entity == entityNote && field.startsWith('data.') && dataPathPattern.hasMatch(field.substring(5))) {
      return (_jsonValue, FieldClass.draft);
    }
    return _fields[field];
  }

  /// Where a set's value breaks the field's schema; null when the field can't be set.
  Set<String>? fieldIssues(String field, Object? value) {
    final schema = _schemaOf(field);
    if (schema == null) return null;
    final issues = ValueIssues();
    schema.$1(value, '', issues);
    return issues.paths;
  }

  FieldClass? fieldClass(String field) => _schemaOf(field)?.$2;

  /// The rule a valid value breaks on its own, as the server's `details.problem`: a patient create
  /// with nothing to recognise, a birth in the future, Other without its text, a referral dated
  /// ahead, a flag change's reason. [today] is the date the rule is checked on (the server's; the
  /// phone's corrected date before it sends).
  String? valueProblem(String op, String? field, Object? value, String today) {
    if (entity == entityReferral) {
      return op == 'create' ? referralProblem(value! as Map<String, Object?>, today) : null;
    }
    if (entity == entityFlagChange) {
      final reason = op == 'create' ? (value! as Map<String, Object?>)['reason'] : null;
      return reason is String && flagReasonInvalid(reason) ? 'reason_invalid' : null;
    }
    if (entity != entityPatient) return null;
    if (op == 'create') {
      final v = value! as Map<String, Object?>;
      if (!isRecognisable(v)) return 'nothing_to_recognise';
      return birthProblem(v['birth'], today) ?? livingProblem(v['livingSituation']);
    }
    if (field == 'birth') return birthProblem(value, today);
    if (field == 'livingSituation') return livingProblem(value);
    return null;
  }

  /// The catalog key a change needs (D37); the server holds the change for review without it.
  String permission(String op, [String? field]) => _permission(op, field);

  /// The records a valid create names, in the server's order.
  List<ParentRef> parentsOfCreate(Map<String, Object?> value) => _parents(value);

  /// The records a valid set's value names: a problem status's encounter, an encounter's patient.
  List<ParentRef> parentsOfSet(String field, Object? value) => _parentsOfSet?.call(field, value) ?? const [];

  /// The fields a create sets on the server, each at version 1, with their values.
  Map<String, Object?> createdFields(Map<String, Object?> value) => _createdFields?.call(value) ?? const {};

  /// What a create records that no set changes, as the phone keeps it with the record.
  Map<String, Object?> attributes(Map<String, Object?> value) => _attributes?.call(value) ?? {...value};

  /// The record's status right after its create.
  String initialStatus(Map<String, Object?> value) => _initialStatus?.call(value) ?? 'active';

  /// The record's status after [field] takes [value], when the field decides it.
  String? statusAfter(String field, Object? value) {
    if (field == 'status') return value is Map<String, Object?> ? value['status'] as String? : value as String?;
    if (field == 'removal') return 'removed';
    if (field == 'enteredInError' &&
        (entity == entityAllergy || entity == entityReferral || entity == entityFlagChange)) {
      return 'entered_in_error';
    }
    if (field == 'voided' && entity == entityOrder) return 'voided';
    if (field == 'ended' && entity == entityPatientAlert) return 'ended';
    return null;
  }

  /// The patient a create is about, when its value names them.
  String? patientOfCreate(String recordId, Map<String, Object?> value) => switch (entity) {
    entityPatient => recordId,
    entityEncounter ||
    entityAlias ||
    entityAllergy ||
    entityConsent ||
    entityProblem ||
    entityIdLink ||
    entityReferral ||
    entityFlagChange ||
    entityPatientAlert => value['patientId'] as String?,
    _ => null,
  };

  /// The record whose patient a create's patient is, when its value names none (lifecycle 4.8): a
  /// problem note's problem, a note's encounter, a sign-off's or a correction's note, an addendum's or
  /// an order's visit.
  ParentRef? patientVia(Map<String, Object?> value) => _patientVia?.call(value);
}

List<ParentRef> _refs(List<(String, Object?)> named) => [
  for (final (entity, id) in named)
    if (id is String) (entity: entity, id: id),
];

const _chart = 'encounters.chart';
const _edit = 'patients.edit';

ParentRef? _via(String entity, Object? id) => id is String ? (entity: entity, id: id) : null;

final Map<String, EntityRules> _registry = {
  entityEncounter: EntityRules._(
    entity: entityEncounter,
    category: 'encounters',
    pausesWithClock: true,
    patientSide: false,
    create: _encounterCreate,
    // Its status is not a field: the server works it out from the visit's notes (lifecycle 2.2). The
    // envelope follows the draft rule; the kind has its own, to Medical at any time and never back.
    fields: {
      'patientId': (_nullable(_uuid), FieldClass.draft),
      'location': (_nullable(_location), FieldClass.draft),
      'locationText': (_locationText, FieldClass.draft),
      'summary': (_summary, FieldClass.draft),
      'kind': (_encounterKind, FieldClass.status),
    },
    permission: (_, _) => _chart,
    parents: (v) => _refs([(entityPatient, v['patientId'])]),
    parentsOfSet: (field, v) => field == 'patientId' ? _refs([(entityPatient, v)]) : const [],
    createdFields: (v) => {
      'patientId': v['patientId'],
      'location': v['location'],
      'locationText': v['locationText'],
      'kind': v['kind'],
    },
    // The server keeps when it started; the phone makes up nothing beside the fields.
    attributes: (_) => {},
    initialStatus: (_) => 'draft',
  ),
  entityNote: EntityRules._(
    entity: entityNote,
    category: 'notes',
    pausesWithClock: true,
    patientSide: false,
    create: _noteCreate,
    // Its answers follow the draft rule (and the note type, which the domain layer checks first:
    // forms 8.1); its status is the reopen's own rule.
    fields: {'status': (_noteStatus, FieldClass.status)},
    permission: (_, _) => _chart,
    parents: (v) => _refs([(entityEncounter, v['encounterId'])]),
    patientVia: (v) => _via(entityEncounter, v['encounterId']),
    createdFields: (v) => {
      'status': 'draft',
      for (final MapEntry(:key, :value) in ((v['data'] as Map<String, Object?>?) ?? const {}).entries)
        'data.$key': value,
    },
    attributes: (v) => {
      for (final name in ['encounterId', 'noteTypeKey', 'noteTypeVersion']) name: v[name],
    },
    initialStatus: (_) => 'draft',
  ),
  entityPatient: EntityRules._(
    entity: entityPatient,
    category: 'patients',
    pausesWithClock: false,
    patientSide: true,
    create: _patientCreate,
    fields: {
      for (final MapEntry(:key, :value) in _patientFields.entries)
        key: (value, identityFields.contains(key) ? FieldClass.identity : FieldClass.keepBoth),
    },
    permission: (_, _) => _edit,
    parents: (_) => const [],
    createdFields: (v) => {
      for (final name in patientFieldNames)
        name: v[name] ?? (name == 'allergyScreen' || name == 'idCardChoice' ? 'not_asked' : null),
    },
    attributes: (v) => {
      for (final MapEntry(:key, :value) in v.entries)
        if (!_patientFields.containsKey(key)) key: value,
    },
  ),
  entityAlias: EntityRules._(
    entity: entityAlias,
    category: 'patients',
    pausesWithClock: false,
    patientSide: true,
    create: _aliasCreate,
    fields: {'removal': (_retraction, FieldClass.setOnce)},
    permission: (_, _) => _edit,
    parents: (v) => _refs([(entityPatient, v['patientId'])]),
  ),
  entityAllergy: EntityRules._(
    entity: entityAllergy,
    category: 'patients',
    pausesWithClock: false,
    patientSide: true,
    create: _allergyCreate,
    fields: {'enteredInError': (_retraction, FieldClass.setOnce)},
    // Recording an allergy registers what the patient says; retracting one is a clinical judgment.
    permission: (op, _) => op == 'create' ? _edit : _chart,
    parents: (v) => _refs([(entityPatient, v['patientId']), (entityEncounter, v['encounterId'])]),
  ),
  entityConsent: EntityRules._(
    entity: entityConsent,
    category: 'patients',
    pausesWithClock: false,
    patientSide: true,
    create: _consentCreate,
    fields: const {},
    permission: (_, _) => _edit,
    parents: (v) => _refs([(entityPatient, v['patientId'])]),
    initialStatus: (_) => 'recorded',
  ),
  entityProblem: EntityRules._(
    entity: entityProblem,
    category: 'problems',
    pausesWithClock: true,
    patientSide: true,
    create: _problemCreate,
    fields: {'status': (_problemStatus, FieldClass.status), 'enteredInError': (_retraction, FieldClass.setOnce)},
    permission: (_, _) => _chart,
    parents: (v) => _refs([
      (entityPatient, v['patientId']),
      (entityEncounter, v['encounterId']),
      (entityProblem, v['recurrenceOf']),
      (entityProblem, v['resolvedInErrorOf']),
    ]),
    parentsOfSet: (field, v) =>
        field == 'status' && v is Map<String, Object?> ? _refs([(entityEncounter, v['encounterId'])]) : const [],
    createdFields: (v) => {
      'status': {'status': v['status'], 'encounterId': v['encounterId']},
    },
    attributes: (v) => {...v}..remove('status'),
    initialStatus: (v) => v['status']! as String,
  ),
  entityProblemNote: EntityRules._(
    entity: entityProblemNote,
    category: 'problems',
    pausesWithClock: true,
    patientSide: true,
    create: _problemNoteCreate,
    fields: const {},
    permission: (_, _) => _chart,
    parents: (v) => _refs([(entityProblem, v['problemId']), (entityEncounter, v['encounterId'])]),
    patientVia: (v) => _via(entityProblem, v['problemId']),
    initialStatus: (_) => 'recorded',
  ),
  entityIdLink: EntityRules._(
    entity: entityIdLink,
    category: 'patients',
    pausesWithClock: true,
    patientSide: true,
    create: _idLinkCreate,
    fields: const {},
    permission: (_, _) => _edit,
    parents: (v) => _refs([(entityPatient, v['patientId'])]),
    // The token stays in the outbox value until confirmed and in id_links, never in a record.
    attributes: (v) => {...v}..remove('token'),
    initialStatus: (_) => 'pending',
  ),
  // Phase 4 (lifecycle 4.6, 4.7): created, never changed. Each is about the patient of the note or
  // visit it names and joins that patient's local work; its parents hold it behind them.
  entitySignoff: EntityRules._(
    entity: entitySignoff,
    category: 'notes',
    pausesWithClock: true,
    patientSide: true,
    create: _signoffCreate,
    fields: const {},
    permission: (_, _) => _chart,
    parents: (v) => _refs([(entityNote, v['noteId'])]),
    patientVia: (v) => _via(entityNote, v['noteId']),
    // What it does to the note is the server's answer (its effect).
    initialStatus: (_) => 'pending',
  ),
  entityAddendum: EntityRules._(
    entity: entityAddendum,
    category: 'notes',
    pausesWithClock: true,
    patientSide: true,
    create: _addendumCreate,
    fields: const {},
    permission: (_, _) => _chart,
    parents: (v) =>
        _refs([(entityEncounter, v['encounterId']), (entityNote, v['noteId']), (entitySignoff, v['signoffId'])]),
    patientVia: (v) => _via(entityEncounter, v['encounterId']),
    initialStatus: (_) => 'written',
  ),
  entityCorrection: EntityRules._(
    entity: entityCorrection,
    category: 'notes',
    pausesWithClock: true,
    patientSide: true,
    create: _correctionCreate,
    fields: const {},
    permission: (_, _) => _chart,
    parents: (v) => _refs([(entityNote, v['noteId']), (entitySignoff, v['signoffId'])]),
    patientVia: (v) => _via(entityNote, v['noteId']),
    // Its outcome is the server's answer.
    initialStatus: (_) => 'pending',
  ),
  // As an allergy: never overwritten, and taken back once, with a reason. Made by anyone who holds
  // referrals.create, a community health worker included; its date is typed, so it never waits for
  // the clock (lifecycle 3.11).
  entityReferral: EntityRules._(
    entity: entityReferral,
    category: 'patients',
    pausesWithClock: false,
    patientSide: true,
    create: _referralCreate,
    fields: {'enteredInError': (_retraction, FieldClass.setOnce)},
    permission: (_, _) => 'referrals.create',
    parents: (v) => _refs([(entityPatient, v['patientId']), (entityEncounter, v['encounterId'])]),
  ),
  // Phase 5 (design 4.5, 6.2): as a referral, never overwritten, and marked entered in error once,
  // with a reason, by its author or a Program Admin (the server's mayChange; anyone else is held). The
  // server sets its time, so the phone keeps the value it sent.
  entityFlagChange: EntityRules._(
    entity: entityFlagChange,
    category: 'patients',
    // PLAN-OPEN (PL-24): do a patient's flag changes pause with the clock? Yes: they are ordered by
    // their own time, as ID link conflicts are (D35), so one made while the clock is off could take
    // the wrong place among them.
    pausesWithClock: true,
    patientSide: true,
    create: _flagChangeCreate,
    fields: {'enteredInError': (_retraction, FieldClass.setOnce)},
    // PLAN-OPEN (BM-69): who may flag a patient? Whoever holds patients.edit, the key that edits the
    // chart; its mark needs the same, as the server's entity says.
    permission: (_, _) => _edit,
    parents: (v) => _refs([(entityPatient, v['patientId'])]),
  ),
  // Phase 6 (design 4.3, 6.1): never overwritten, and voided once, with a reason, by its author (the
  // server's mayChange; anyone else's void is held for a Program Admin). It is about its visit's
  // patient and waits with the visit's other records, timed by the clock as the visit is (D35). The
  // server keeps its time and flags; the phone keeps the value it sent.
  entityOrder: EntityRules._(
    entity: entityOrder,
    category: 'inventory',
    pausesWithClock: true,
    patientSide: true,
    create: _orderCreate,
    fields: {'voided': (_retraction, FieldClass.setOnce)},
    permission: (_, _) => _chart,
    // The note a mapping fired on, so a refused or held note holds the line it suggested.
    parents: (v) => _refs([(entityEncounter, v['encounterId']), (entityNote, v['noteId'])]),
    patientVia: (v) => _via(entityEncounter, v['encounterId']),
  ),
  // Phase 6 (design 4.4, 6.2): never overwritten, and ended once, with a reason, by anyone who charts.
  // It is dated by its own time, as an allergy is, so it never waits for the clock (D35).
  entityPatientAlert: EntityRules._(
    entity: entityPatientAlert,
    category: 'patients',
    pausesWithClock: false,
    patientSide: true,
    create: _patientAlertCreate,
    fields: {'ended': (_retraction, FieldClass.setOnce)},
    // PLAN-OPEN (BM-96): who adds and ends a patient alert? Whoever charts (encounters.chart), online
    // or offline, ending one with a reason, as the server's entity says; the server holds an end
    // from someone the alert is hidden from for a reviewer who may read it.
    permission: (_, _) => _chart,
    parents: (v) => _refs([(entityPatient, v['patientId'])]),
  ),
};

/// The rules of a change's entity; null for an activity log entry, which is no record.
EntityRules? rulesFor(String entity) => _registry[entity];

/// Every entity a record can be.
Iterable<String> get recordEntities => _registry.keys;

/// The outbox category of a change's entity.
String categoryOf(String entity) => _registry[entity]?.category ?? 'activity';

/// Where an offline audit entry breaks the API's AuditAppend; empty when it is valid.
Set<String> auditIssues(Object? value) {
  final issues = ValueIssues();
  _auditAppend(value, '', issues);
  return issues.paths;
}

/// The records a change names (design 2.9-2): for a create, its parents; for a set, what its value
/// names. A valid value is assumed; anything else names nothing.
List<ParentRef> parentsOf({required String entity, required String op, String? field, Object? value}) {
  final rules = rulesFor(entity);
  if (rules == null) return const [];
  if (op == 'create') return value is Map<String, Object?> ? rules.parentsOfCreate(value) : const [];
  if (op == 'set' && field != null) return rules.parentsOfSet(field, value);
  return const [];
}

// ------------------------------------------------------------------------------------------------
// Identity fields (design 2.4): what a fill is
// ------------------------------------------------------------------------------------------------

int _birthYear(Map<String, Object?> b) =>
    b['precision'] == 'day' ? int.parse((b['date']! as String).substring(0, 4)) : (b['year']! as num).toInt();

/// [next] keeps every recorded part of [cur] and only adds to it: a legal name part that was
/// missing; a year made a date in that year; an estimate made a year or a date within
/// [estimateRange] of it. (fields.ts `fills`.)
bool fills(String field, Object? cur, Object? next) {
  if (next == null || cur is! Map<String, Object?> || next is! Map<String, Object?>) return false;
  if (field == 'legalName') {
    return (cur['given'] == null || next['given'] == cur['given']) &&
        (cur['family'] == null || next['family'] == cur['family']);
  }
  if (cur['precision'] == 'year') return next['precision'] == 'day' && _birthYear(next) == cur['year'];
  if (cur['precision'] == 'estimated') {
    return next['precision'] != 'estimated' && (_birthYear(next) - _birthYear(cur)).abs() <= estimateRange;
  }
  return false;
}

/// An estimate refined to a stated year or date further away than [estimateRange]: sent, and kept
/// for an admin to check (design 11.5).
bool refinedOutOfRange(Object? cur, Object? next) =>
    cur is Map<String, Object?> &&
    next is Map<String, Object?> &&
    cur['precision'] == 'estimated' &&
    next['precision'] != 'estimated' &&
    (_birthYear(next) - _birthYear(cur)).abs() > estimateRange;

/// records.ts isBlank: an empty object is blank too.
bool isBlankValue(Object? v) => v == null || v == '' || (v is List && v.isEmpty) || (v is Map && v.isEmpty);

/// Defaults that record nothing yet: an allergy screen or ID card choice "not asked" is blank.
bool isBlankField(String field, Object? value) =>
    ((field == 'allergyScreen' || field == 'idCardChoice') && value == 'not_asked') || isBlankValue(value);

/// Problem statuses in the order they move (design 9.2): only an admin moves one back.
int problemStatusRank(Object? status) => problemStatuses.indexOf(status! as String);
