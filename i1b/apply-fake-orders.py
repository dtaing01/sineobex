import sys, pathlib
root = pathlib.Path('/home/user/sineobex/.claude/worktrees/p6-i1b')
path = root / 'apps/mobile/test/sync/fake_server.dart'
src = path.read_text()
section = pathlib.Path('<scratch>/p6/i1b/fake-orders-section.dart').read_text()

def rep(old, new, count=1):
    global src
    n = src.count(old)
    if n != count:
        sys.exit(f'expected {count} of {old[:80]!r}, found {n}')
    src = src.replace(old, new)

# imports
rep("import 'package:sineobex_field/forms/visible.dart';\n",
    "import 'package:sineobex_field/forms/visible.dart';\n"
    "import 'package:sineobex_field/orders/allergy_check.dart' show AllergyOutcome, allergyMatches, allergyOutcome;\n"
    "import 'package:sineobex_field/orders/rules.dart' show ReviewFlag, mayOrderItem, orderProblem, orderVisibleTo;\n")
rep("import 'package:sineobex_field/presets/models.dart' show FlagColor, FlagTier, PresetState;\n",
    "import 'package:sineobex_field/presets/models.dart'\n"
    "    show\n"
    "        BagBody,\n"
    "        BundleBody,\n"
    "        FlagColor,\n"
    "        FlagTier,\n"
    "        ItemBody,\n"
    "        ItemSensitivity,\n"
    "        OrderCategoryBody,\n"
    "        PresetBody,\n"
    "        PresetState,\n"
    "        SettingsBody,\n"
    "        parsePreset;\n")

# header
header = '''/// projection, as for every other record.
///
/// Phase 6's orders (design 6.1, 6.3), as services/api/src/sync/entities/order.ts, inventory/movements.ts,
/// sync/read-rules.ts and sync/review.ts build them, each rule with its case in fake_parity_test.dart
/// named as the API's own: the value through the phone's registry, and the visit and the note as its
/// parents; then, before anything is written, the item (one of the team's, in any state, at a version
/// it holds: `unknown_item`), the bag (`unknown_bag`), the result (`orderProblem` at the order's
/// version) and the note (one of the same visit: `note_other_visit`), each settled by the same record
/// sent again; a bundle at a version the team does not hold, and a field map it does not hold, stored
/// as none; a version it does not hold, a body that does not parse or a category it does not hold, a
/// definition error ([_orderChecks]); the flags, never a refusal, by the credential [signedUnder] finds
/// for the order's time and by the allergy re-check over the patient's merged group as the server
/// holds it, in the row, in the answer's details and in the `order_flagged` notice to its author; the
/// order's time, never later than its receipt, a held order's hold time; its dispense, and its void's
/// return, dated by the void's own time, never before the order's nor after its receipt, in the
/// fake's own ledger ([movements], [balanceOf]), a late one a count already held followed by its
/// `count_absorbed`, and the line's alerts opened and closed by [alertEffect], whose answers
/// stock-rules.json holds ([stockAlerts]); nothing of stock in any answer; `voided` set once, by its
/// author, anyone else's held for a Program Admin, and a second kept in history; a held order or void a
/// Program Admin rejects telling its sender `order_not_applied`, naming the patient of its visit, or
/// none for a visit with no patient; the read rule ([_orderRead]) in the sync read and a value sent
/// back, the void's reason only to its author and Program Admins; another team's order missing; and
/// each order its own receipt instant. A test counts a line as I2's count route will ([countLine]).
/// Not mirrored: the team lock and the audit events (`order.created`, `order.flagged`,
/// `order.allergy_override`, `order.voided`, `inventory.alert_opened` and `inventory.alert_closed`);
/// outings, which the fake holds none of until the field bundle brings them, so every order's outing
/// is stored as none, as the API stores one the team does not hold, and every movement and alert is on
/// none; a stock location's own row, a movement naming its bag or none for the team's stock; the review
/// queue and the orders to review; the visit read, with its orders among `records`, which tests script
/// (`scripted_api.dart`); and `queuePush` and the drain.
class FakeSyncServer {'''
rep('/// projection, as for every other record.\nclass FakeSyncServer {', header)

# the new section before the reads
rep('  // ---- reads ----\n', section + '  // ---- reads ----\n')

# readsEntity
rep('''    entityAddendum ||
    entityCorrection => perms.contains('encounters.chart'),
    entityProblem || entityProblemNote => mayViewProblems(perms),''',
'''    entityAddendum ||
    entityCorrection ||
    entityOrder => perms.contains('encounters.chart'),
    entityProblem || entityProblemNote => mayViewProblems(perms),''')
rep('''  /// VS-1): a visit's records encounters.chart, a problem and its notes the problem list's rule, every
  /// other record, a referral among them, patients.view.''',
'''  /// VS-1): a visit's records encounters.chart, its orders among them, a problem and its notes the
  /// problem list's rule, every other record, a referral among them, patients.view.''')

# asRead
rep('''      case entityFlagChange:
        return _flagChangeShown(userId, perms, r, _flagHead(r.teamId, r.attributes['flagId']));
      // Who recorded it''',
'''      case entityFlagChange:
        return _flagChangeShown(userId, perms, r, _flagHead(r.teamId, r.attributes['flagId']));
      // By the order rule, and once voided without its reason for whoever neither placed it nor
      // manages the team's people (read-rules.ts orderShown).
      case entityOrder:
        return _orderShown(userId, perms, r);
      // Who recorded it''')

# readSnapshot
rep('''                  entityReferral || entityFlagChange => const ['enteredInError'],
                  _ => r.fields.keys,''',
'''                  entityReferral || entityFlagChange => const ['enteredInError'],
                  entityOrder => const ['voided'],
                  _ => r.fields.keys,''')
rep('''  /// A record as the sync read sends it: a visit shows each of its fields, at version 0 until one is
  /// written (encounter.ts load), and a referral and a flag change their mark.''',
'''  /// A record as the sync read sends it: a visit shows each of its fields, at version 0 until one is
  /// written (encounter.ts load), a referral and a flag change their mark, and an order its void.''')

# patientOf
rep('''    entitySignoff || entityCorrection => _patientOf(records[r!.attributes['noteId']]),
    _ => r?.patientId,''',
'''    entitySignoff || entityCorrection => _patientOf(records[r!.attributes['noteId']]),
    entityOrder => _patientOf(records[r!.attributes['encounterId']]),
    _ => r?.patientId,''')
rep('''  /// The patient a record is about now: a visit's, and through it its notes' and what hangs off them.''',
'''  /// The patient a record is about now: a visit's, and through it its notes', its orders' and what
  /// hangs off them.''')

# fieldForAnswer
rep('''      return ((shown['fields']! as Map<String, Object?>)[field] as Map<String, Object?>?) ?? rec.state(field);
    }
    return rec.state(field);
  }''',
'''      return ((shown['fields']! as Map<String, Object?>)[field] as Map<String, Object?>?) ?? rec.state(field);
    }
    if (rec.entity == entityOrder) {
      final shown = _orderShown(userId, perms, rec);
      if (shown == null) return _nothingShown;
      return ((shown['fields']! as Map<String, Object?>)[field] as Map<String, Object?>?) ?? rec.state(field);
    }
    return rec.state(field);
  }''')
rep('''  /// entered-in-error change's reason only to its author and Program Admins, as they are when the
  /// answer is made (review finding MJ-1).''',
'''  /// entered-in-error change's reason only to its author and Program Admins, as they are when the
  /// answer is made (review finding MJ-1), and an order's void as [_orderShown] shows it.''')

# set: the void's author rule
rep('''    // A Medical visit's summary from a sender the sync read withholds it from is held, whatever''',
'''    // An order is voided by its author; anyone else's void is held for a Program Admin, whose accept
    // applies it as its sender made it (order.ts mayChange, BM-94).
    if (rules.entity == entityOrder && named.author != actor.userId && actor.approvedBy == null) {
      return _rejected('permission');
    }
    // A Medical visit's summary from a sender the sync read withholds it from is held, whatever''')

# writeValue: the void's movement
rep('''    if (s.rec.entity == entityAlias) _rematch(s.rec.patientId!, 'edit');''',
'''    if (s.rec.entity == entityAlias) _rematch(s.rec.patientId!, 'edit');
    if (s.rec.entity == entityOrder && s.field == 'voided') _voidMoves(s);''')

# write: status
rep('''          (entityFlagChange, 'enteredInError'):
        rec.status = 'entered_in_error';''',
'''          (entityFlagChange, 'enteredInError'):
        rec.status = 'entered_in_error';
      case (entityOrder, 'voided'):
        rec.status = 'voided';''')

# create: the checks
rep('''    NoteTypeDef? noteType;
    String? authorCredential;
    _FlagHead? flag;
    switch (rules.entity) {''',
'''    NoteTypeDef? noteType;
    String? authorCredential;
    _FlagHead? flag;
    ({Map<String, Object?>? refusal, Map<String, Object?> attributes, List<String> flags})? order;
    switch (rules.entity) {''')
rep('''      // In this order (note.ts applyCreate): the type and the visit, which the worker can fix; the''',
'''      case entityOrder:
        order = _orderChecks(actor, c, v);
        if (order.refusal case final refusal?) return refusal;
      // In this order (note.ts applyCreate): the type and the visit, which the worker can fix; the''')
rep('''      case entityEncounter:
        // What the server keeps with a visit and no set changes (encounter.ts load).''',
'''      // As its row holds it (order.ts load): its time, never later than its receipt, to the
      // millisecond; then its flags' notice to its author and its dispense, and the flags in the
      // answer, so the phone holds them before the record reaches it. Nothing of stock, ever.
      case entityOrder:
        final receipt = record.storedAt!;
        final made = _toMs(DateTime.parse(at));
        final orderedAt = made.isAfter(receipt) ? receipt : made;
        final team = (actor.teamId ?? homeTeam)!.toLowerCase();
        record.teamId = team;
        record.attributes
          ..clear()
          ..addAll({
            ...order!.attributes,
            'orderedAt': _isoMs(orderedAt),
            'clockVerified': c['clockVerified'] == true,
          });
        if (order.flags.isNotEmpty) _notify(actor.userId, 'order_flagged', entityOrder, recordId);
        _writeMovement(
          teamId: team,
          bagId: order.attributes['locationId'] as String?,
          itemId: order.attributes['itemId']! as String,
          quantity: -(v['quantity']! as int),
          reason: 'dispense',
          orderId: recordId,
          at: orderedAt,
          receivedAt: receipt,
          recordedBy: actor.userId,
          clockVerified: c['clockVerified'] == true,
          deviceId: actor.deviceId,
          changeId: changeId,
        );
        if (order.flags.isNotEmpty) details = {'flags': order.flags};
      case entityEncounter:
        // What the server keeps with a visit and no set changes (encounter.ts load).''')

# rejectHeld
rep('''  /// A Program Admin rejects a change held for review (review.ts decideQuarantine): it stays held,
  /// decided, and a retry says so. A held sign-off rejected tells its sender the note needs
  /// completing again, a held correction that it needs correcting again, and a held flag change that
  /// it was not made.
  void rejectHeld(String changeId) {
    final c = quarantine[changeId]!;
    rejectedHeld.add(changeId);
    _signoffNotApplied(held[changeId]!.userId, c);
    _correctionNotApplied(held[changeId]!.userId, c);
    _flagChangeNotApplied(held[changeId]!.userId, c);
  }''',
'''  /// A Program Admin rejects a change held for review (review.ts decideQuarantine): it stays held,
  /// decided, and a retry says so. A held sign-off rejected tells its sender the note needs
  /// completing again, a held correction that it needs correcting again, and a held flag change, and a
  /// held order or its void, that it was not made.
  void rejectHeld(String changeId) {
    final c = quarantine[changeId]!;
    rejectedHeld.add(changeId);
    _signoffNotApplied(held[changeId]!.userId, c);
    _correctionNotApplied(held[changeId]!.userId, c);
    _flagChangeNotApplied(held[changeId]!.userId, c);
    _orderOrAlertNotApplied(changeId);
  }''')

# classes
rep('''class FakeNotice {''', '''/// A stock movement (stock_movements): its line (its team, its bag or none for the team's stock, and
/// its item), what it moved and why, and when: its own time ([effectiveAt]) and when the server
/// received it.
class FakeMovement {
  FakeMovement({
    required this.id,
    required this.teamId,
    required this.bagId,
    required this.itemId,
    required this.quantity,
    required this.reason,
    required this.orderId,
    required this.absorbs,
    required this.counted,
    required this.effectiveAt,
    required this.receivedAt,
    required this.recordedBy,
    required this.clockVerified,
    required this.deviceId,
    required this.changeId,
  });
  final String id;
  final String teamId;
  final String? bagId;
  final String itemId;

  /// Signed: a dispense takes away, a void gives back.
  final int quantity;

  /// dispense, void, setup_count or count_absorbed here; the portal's restocks, receipts, recounts
  /// and Not carried are I2's.
  final String reason;

  /// The order a dispense or a void moves for.
  final String? orderId;

  /// The movement a `count_absorbed` row gives back.
  final String? absorbs;

  /// What a count found.
  final int? counted;
  final DateTime effectiveAt;
  final DateTime receivedAt;
  final String recordedBy;
  final bool clockVerified;
  final String? deviceId;
  final String? changeId;

  /// Whether it is a movement of [teamId]'s line of [itemId] in [bagId] (none: the team's stock).
  bool isOn(String teamId, String? bagId, String itemId) =>
      this.teamId == teamId.toLowerCase() && this.bagId == bagId?.toLowerCase() && this.itemId == itemId.toLowerCase();
}

/// A stock alert (stock_alerts): its line, its kind (negative or below_minimum), and the movements
/// that opened and closed it.
class FakeStockAlert {
  FakeStockAlert({
    required this.id,
    required this.teamId,
    required this.bagId,
    required this.itemId,
    required this.kind,
    required this.openedAt,
    required this.openedByMovement,
    required this.openedBy,
  });
  final String id;
  final String teamId;
  final String? bagId;
  final String itemId;
  final String kind;
  final DateTime openedAt;
  final String openedByMovement;
  final String openedBy;
  DateTime? closedAt;
  String? closedByMovement;

  /// Whether it is an alert of [teamId]'s line of [itemId] in [bagId] (none: the team's stock).
  bool isOn(String teamId, String? bagId, String itemId) =>
      this.teamId == teamId.toLowerCase() && this.bagId == bagId?.toLowerCase() && this.itemId == itemId.toLowerCase();
}

class FakeNotice {''')

rep('''  /// The patient a `flag_change_not_applied` notice is about (user_notices.patient_id, design 6.2);
  /// null for any other.''',
'''  /// The patient a `flag_change_not_applied` or `order_not_applied` notice is about
  /// (user_notices.patient_id, phase 5 design 6.2, phase 6 design 6.1); null for any other.''')
rep('''  /// A notice with no text (user_notices). Only a held sign-off's or correction's names a note, and
  /// only a held flag change's a patient.''',
'''  /// A notice with no text (user_notices). Only a held sign-off's or correction's names a note, and
  /// only a held flag change's or order's a patient.''')

path.write_text(src)
print('ok')
