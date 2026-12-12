import 'dart:convert';

import 'package:flutter/material.dart';

import '../../patients/flags.dart' show NotAppliedFlagChange;
import '../../sync/local_store.dart' show StuckAnswer;
import '../patients/patient_labels.dart' show patientFieldLabels;

/// Words for sync states. Patient details never appear in these: field names, counts and times.

/// "data.wound.length_cm" → "Wound length cm". Phase 4 replaces this with the note type's labels.
/// Patient fields use the intake form's words ("Usually found").
String fieldLabel(String field) {
  final known = patientFieldLabels[field] ?? _recordFieldLabels[field];
  if (known != null) return known;
  final raw = field.startsWith('data.') ? field.substring(5) : field;
  final words = raw
      .replaceAll('.', ' ')
      .replaceAll('_', ' ')
      .replaceAllMapped(RegExp('([a-z])([A-Z])'), (m) => '${m[1]} ${m[2]}');
  final lower = words.toLowerCase().trim();
  return lower.isEmpty ? field : lower[0].toUpperCase() + lower.substring(1);
}

/// A field value as text, for the side-by-side view.
String valueText(Object? value) => switch (value) {
  null || '' => '(blank)',
  String() => value,
  num() || bool() => '$value',
  _ => const JsonEncoder.withIndent('  ').convert(value),
};

const _recordFieldLabels = {'status': 'Status', 'removal': 'Removed', 'enteredInError': 'Entered in error'};

String categoryLabel(String category) => switch (category) {
  'encounters' => 'Patient encounters',
  'notes' => 'Notes',
  // Phase 3 (design 2.1): a patient's details, street names, allergies, consents and ID cards;
  // problems and their notes.
  'patients' => 'Patients',
  'problems' => 'Problems',
  // Phase 6 (design 6.1): the items given and tests done at a visit (PRD main 575's words).
  'inventory' => 'Encounter inventory',
  'activity' => 'Activity log',
  _ => category,
};

/// What kind of record a change is, as a heading: "Street name", "ID card".
String entityLabel(String entity) => switch (entity) {
  'encounter' => 'An encounter',
  'encounter_note' => 'A note',
  'patient' => 'Patient details',
  'patient_alias' => 'Street name',
  'patient_allergy' => 'Allergy',
  'patient_consent' => 'Consent decision',
  'problem' => 'Problem',
  'problem_note' => 'Problem note',
  'id_link' => 'ID card',
  // Phase 4: a note's sign-offs, addenda, corrections and referrals.
  'note_signoff' => 'Sign-off',
  'note_addendum' => 'Addendum',
  'note_correction' => 'Correction',
  'referral' => 'Referral',
  // Phase 5: a patient's flag changes.
  'patient_flag_change' => 'Flag change',
  // Phase 6 (design 8.8): an item given or a test done at a visit, and a patient's alert.
  'encounter_order' => 'Order',
  'patient_alert' => 'Patient alert',
  _ => 'A record',
};

/// The words for a refusal's `details.problem` (design 2.6), or null for one without its own.
String? problemLabel(String? problem) => switch (problem) {
  'nothing_to_recognise' => 'This person needs a name or a description. Add one, then it sends again.',
  'birth_in_future' => 'The date of birth is in the future. Check it with them.',
  'living_other_text' => 'An “Other” living situation needs a few words.',
  'too_many_aliases' => 'A person can have up to 20 street names. Remove one first.',
  'too_many_allergies' => 'A person can have up to 30 allergies listed.',
  'allergy_listed' => 'An allergy is listed, so “No known allergies” can’t be saved.',
  'not_resolved' => 'The problem this asks about isn’t Resolved any more.',
  'identity_admin_only' => 'A recorded legal name or birth date is corrected by a Program Admin.',
  'resolved_needs_admin' => 'Only a Program Admin moves a problem out of Resolved.',
  'status_backwards' => 'A problem’s status doesn’t go back.',
  'record_exists' => 'A record with this ID is already on the server.',
  // The server holds another change under this one's ID, and the phone makes no new ID for it (push.ts
  // reused, review finding SA-3): nothing on the phone fixes it, so whom to tell.
  'change_id_reused' =>
    'The server already holds another change under this one’s ID, so it can’t take this one. Tell a Program Admin.',
  'server_constraint' =>
    'This entry has a problem the app can’t explain. Edit it and send it again; your team’s admin has been told.',
  'token_taken' => 'This card’s code was already in use. Make a new card.',
  'patient_missing' => 'The patient this belongs to isn’t on the team’s list.',
  'problem_missing' => 'The problem this belongs to isn’t on the team’s list.',
  'encounter_missing' => 'The visit this names isn’t on the team’s list.',
  'record_missing' => 'The record this changes isn’t on the team’s list.',
  'patient_merged' => 'This chart was merged. Make a new card from the kept chart.',
  // Phase 4 (lifecycle 4.1, 9.13): the problems a worker can fix, in the design's words.
  'content_changed' => 'This note changed after you completed it. Open it, read it and complete it again.',
  'incomplete' => 'This is missing something the note needs. Open the note and try again.',
  'red_flags_first' => 'Answer the red-flag question first, then complete again.',
  'field_changed' => 'Someone corrected this answer first. Open the note and check it.',
  'medical_note_needs_patient' => 'A clinical note needs a patient. Choose who this visit is for.',
  'unknown_note_type' => 'This note type isn’t on your team’s list. Choose the note type again.',
  'definition_error' => 'This couldn’t be checked. Tell a Program Admin.',
  'encounter_note_missing' || 'note_signoff_missing' => 'The note this belongs to isn’t on the team’s list.',
  'encounter_other_patient' => 'The visit this names belongs to someone else.',
  // An answer its note type refuses (forms 7.1): the design gives no sentence of its own.
  'unknown_path' ||
  'wrong_type' ||
  'unknown_option' ||
  'out_of_range' ||
  'too_long' ||
  'excluded_pair' ||
  'exclusive_with_others' => 'This answer doesn’t fit the note’s form. Open the note and change it.',
  'referral_in_future' => 'A referral can’t be dated in the future.',
  // Phase 5 (design 6.2, 8.2): a flag change's two refusals a worker can fix.
  'unknown_flag' => 'This flag isn’t on your team’s list. Choose a flag.',
  'reason_invalid' => 'The reason is empty or too long. Change the reason.',
  _ => null,
};

/// A sync fault (plan risk 16, row TM-39): the server keeps answering a change the same way, so nothing
/// confirms it, by the kind of answer it last got ([on]): under a hash this phone never sent, or
/// refusing the one it sent. Nothing on the phone fixes either: what happened, and whom to tell, as
/// beside `definition_error`. A fault always has its kind; without one it reads as the first.
// PLAN-OPEN (PL-36): who fixes a sync fault, and with what? These words send the person to a Program Admin, but no
// tool shows a Program Admin a phone's faults or corrects the server's copy; the change stays here and keeps trying.
String syncFaultLabel(StuckAnswer? on) => switch (on) {
  StuckAnswer.hashRefused => 'The server can’t read this change the way this phone wrote it. Tell a Program Admin.',
  StuckAnswer.otherHash ||
  null => 'The server’s copy of this change doesn’t match what this phone sent. Tell a Program Admin.',
};

/// What becomes of a sync fault meanwhile.
const syncFaultKeptLine = 'It stays on this phone and keeps trying to sync.';

/// A notice that needs no fix (design 12.1, Needs attention): kind and field only, never a value. A
/// held flag change's notice says what the phone holds of the change ([flagChange]): a set, a clear or
/// an Entered in error mark, else nothing of it (review finding W1).
String noticeLabel(String kind, String? field, {NotAppliedFlagChange? flagChange}) => switch (kind) {
  'kept_both' =>
    'Two values recorded for ${field == null ? 'a field' : fieldLabel(field)}. Someone who knows this person will choose.',
  'nothing_to_recognise' => 'Kept the name: this person would have had no name or description left.',
  'possible_duplicate' => 'A reviewer will check whether this person already has a chart.',
  'problem_retracted' => 'Your note was saved on a problem someone marked entered in error.',
  'id_link_superseded' =>
    'Another new card was made after yours. That card is the valid one; yours won’t open the chart.',
  'id_link_kept' => 'Another new card was made for the same patient at about the same time. Yours is the valid one.',
  'id_link_conflict' => 'Two new cards were made for one patient. The newer one is the valid one.',
  'problem_reversal_decided' => 'A Program Admin answered your request about a problem marked Resolved by mistake.',
  'conflict_resolved' => 'Someone chose the other value for a change you made. Yours stays in the record’s history.',
  // Phase 4 (lifecycle 9.13). The server's notice of a sign-off it held that won't reach the chart has
  // a kind of its own (4.6), so no state of the phone's words it.
  'change_not_applied' => 'Only the note’s author can do that. Nothing was changed.',
  'signoff_not_applied' => 'Your Complete of this note wasn’t applied. Open it and complete it again.',
  // A held correction that won't reach the chart (review finding VS-6): its kind alone words it.
  'correction_not_applied' => 'Your correction of this note wasn’t applied. Open it and correct it again.',
  // Lifecycle 3.4 asks for this, and 9.13 has no sentence for it: the coordinator's wording.
  'finished_differently' =>
    'This note was already finished with different content. Open it and read what was finished.',
  'note_saved_unsigned' => 'Your credential can’t sign this note type. It was saved unsigned for a co-signer.',
  'late_change_kept' =>
    'The note was already finished. Your change was kept in its history. Add an addendum if it matters.',
  'note_corrected' => 'A note you signed was corrected. It needs your review again.',
  // Lifecycle 4.10 names these and 9.13 gives them no sentence: words of the screens' own.
  'note_cosigned' => 'A visit you charted was co-signed.',
  'note_attested' => 'A visit you signed was attested.',
  'note_assigned' => 'A note was assigned to you to finish.',
  // Phase 5 (design 6.2, 8.2): a held flag change a Program Admin didn't apply.
  'flag_change_not_applied' => switch (flagChange) {
    NotAppliedFlagChange.set => 'A flag you set wasn’t applied. Open the patient to set it again.',
    NotAppliedFlagChange.clear => 'A flag you cleared wasn’t applied. Open the patient to clear it again.',
    NotAppliedFlagChange.mark => 'Your Entered in error mark wasn’t applied. Open the patient to mark it again.',
    null => 'A flag change you made wasn’t applied. Open the patient to check their flags.',
  },
  _ => 'Something changed after it synced.',
};

String reasonLabel(String? reason) => switch (reason) {
  'validation' => 'Something in it needs fixing',
  'stale_reference' => 'The record it belongs to has changed',
  'record_locked' => 'The note was signed',
  'signing_rule' => 'Needs a co-signer',
  'permission' => 'Sent to a Program Admin',
  _ => 'Not accepted',
};

String timeOfDay(BuildContext context, DateTime t) =>
    MaterialLocalizations.of(context).formatTimeOfDay(TimeOfDay.fromDateTime(t.toLocal()));

String plural(int n, String one, [String? many]) => '$n ${n == 1 ? one : (many ?? '${one}s')}';

/// Another team's unsynced work on this phone (null: a database that couldn't be read).
String elsewhereText(int? n) => n == null
    ? 'Records from another team are on this phone and couldn’t be checked. They stay until they sync.'
    : '${plural(n, 'change')} for another team ${n == 1 ? 'is' : 'are'} waiting on this phone. '
          '${n == 1 ? 'It syncs' : 'They sync'} when you work in that team.';

/// "7 minutes behind" / "3 minutes ahead".
String offsetText(Duration offset) {
  final minutes = offset.inMinutes.abs();
  final amount = minutes >= 1 ? plural(minutes, 'minute') : plural(offset.inSeconds.abs(), 'second');
  // offset = server time minus phone time: positive means the phone is behind.
  return offset.isNegative ? '$amount ahead of' : '$amount behind';
}
