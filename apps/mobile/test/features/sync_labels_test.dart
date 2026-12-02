import 'package:flutter_test/flutter_test.dart';
import 'package:sineobex_field/features/sync/sync_labels.dart';
import 'package:sineobex_field/patients/flags.dart' show NotAppliedFlagChange;
import 'package:sineobex_field/sync/entities.dart';
import 'package:sineobex_field/sync/local_store.dart' show StuckAnswer;

/// Needs attention names a change by its kind of record and the unsynced summary by its category:
/// a kind added to the registry without words would show "A record" or a raw key.
void main() {
  test('every kind of record has a heading', () {
    for (final entity in recordEntities) {
      expect(entityLabel(entity), isNot('A record'), reason: entity);
    }
  });

  test('the notices of a note’s life are worded by their kind alone (lifecycle 3.4, 9.13)', () {
    expect(noticeLabel('change_not_applied', null), 'Only the note’s author can do that. Nothing was changed.');
    expect(
      noticeLabel('signoff_not_applied', null),
      'Your Complete of this note wasn’t applied. Open it and complete it again.',
    );
    expect(
      noticeLabel('finished_differently', null),
      'This note was already finished with different content. Open it and read what was finished.',
    );
  });

  test('each problem a worker can fix has the design’s sentence (lifecycle 4.1, 9.13)', () {
    const sentences = {
      'content_changed': 'This note changed after you completed it. Open it, read it and complete it again.',
      'incomplete': 'This is missing something the note needs. Open the note and try again.',
      'red_flags_first': 'Answer the red-flag question first, then complete again.',
      'field_changed': 'Someone corrected this answer first. Open the note and check it.',
      'medical_note_needs_patient': 'A clinical note needs a patient. Choose who this visit is for.',
      'unknown_note_type': 'This note type isn’t on your team’s list. Choose the note type again.',
      'definition_error': 'This couldn’t be checked. Tell a Program Admin.',
      'encounter_note_missing': 'The note this belongs to isn’t on the team’s list.',
      'note_signoff_missing': 'The note this belongs to isn’t on the team’s list.',
      'encounter_other_patient': 'The visit this names belongs to someone else.',
    };
    for (final MapEntry(key: problem, value: sentence) in sentences.entries) {
      expect(problemLabel(problem), sentence, reason: problem);
    }
    // An answer its note type refuses (forms 7.1), whichever rule.
    for (final problem in [
      'unknown_path',
      'wrong_type',
      'unknown_option',
      'out_of_range',
      'too_long',
      'excluded_pair',
      'exclusive_with_others',
    ]) {
      expect(problemLabel(problem), 'This answer doesn’t fit the note’s form. Open the note and change it.');
    }
  });

  test('every notice of a note’s life has a sentence of its own (lifecycle 4.10, 9.13)', () {
    expect(
      noticeLabel('note_saved_unsigned', null),
      'Your credential can’t sign this note type. It was saved unsigned for a co-signer.',
    );
    expect(
      noticeLabel('late_change_kept', null),
      'The note was already finished. Your change was kept in its history. Add an addendum if it matters.',
    );
    expect(noticeLabel('note_corrected', null), 'A note you signed was corrected. It needs your review again.');
    const fallback = 'Something changed after it synced.';
    for (final kind in ['note_cosigned', 'note_attested', 'note_assigned']) {
      expect(noticeLabel(kind, null), isNot(fallback), reason: kind);
    }
  });

  // Phase 5 (design 8.2; card P5-needs-attention), written ahead of its code: a flag change's two
  // refusals a worker can fix and its notice, word for word.
  test('a flag change’s refusals and its notice have the design’s sentences (phase 5 design 8.2)', () {
    expect(problemLabel('unknown_flag'), 'This flag isn’t on your team’s list. Choose a flag.');
    expect(problemLabel('reason_invalid'), 'The reason is empty or too long. Change the reason.');
    expect(
      noticeLabel('flag_change_not_applied', null, flagChange: NotAppliedFlagChange.set),
      'A flag you set wasn’t applied. Open the patient to set it again.',
    );
    expect(entityLabel('patient_flag_change'), 'Flag change');
  });

  // Review finding W1: the notice of a held flag change follows what the phone holds of it.
  test('a held flag change’s notice says what it was: a set, a clear, a mark, or nothing the phone holds', () {
    expect(
      {
        for (final change in [...NotAppliedFlagChange.values, null])
          change?.name: noticeLabel('flag_change_not_applied', null, flagChange: change),
      },
      {
        'set': 'A flag you set wasn’t applied. Open the patient to set it again.',
        'clear': 'A flag you cleared wasn’t applied. Open the patient to clear it again.',
        'mark': 'Your Entered in error mark wasn’t applied. Open the patient to mark it again.',
        null: 'A flag change you made wasn’t applied. Open the patient to check their flags.',
      },
    );
  });

  // Plan risk 16 (row TM-39): a change the server keeps answering the same way, under a hash this phone
  // never sent or refusing the one it sent (review A and B, question 1). Nothing on the phone fixes it:
  // what happened, by the kind of answer, and whom to tell, as beside definition_error's.
  test('a sync fault says what happened, by the kind of answer, whom to tell, and that the change stays', () {
    expect(
      {
        for (final on in [...StuckAnswer.values, null]) on?.name: syncFaultLabel(on),
      },
      {
        'otherHash': 'The server’s copy of this change doesn’t match what this phone sent. Tell a Program Admin.',
        'hashRefused': 'The server can’t read this change the way this phone wrote it. Tell a Program Admin.',
        null: 'The server’s copy of this change doesn’t match what this phone sent. Tell a Program Admin.',
      },
    );
    expect(syncFaultKeptLine, 'It stays on this phone and keeps trying to sync.');
    expect(problemLabel('definition_error'), endsWith(' Tell a Program Admin.'));
  });

  // Review finding SA-3: a change under an ID the server holds for another change is refused, and the
  // phone makes no new ID for it. Nothing on the phone fixes it, so the words say whom to tell, as
  // the server's own message does.
  test('a change whose ID the server holds for another change says so, and whom to tell', () {
    expect(
      problemLabel('change_id_reused'),
      'The server already holds another change under this one’s ID, so it can’t take this one. '
      'Tell a Program Admin.',
    );
  });

  test('every outbox category has a name', () {
    for (final entity in [...recordEntities, entityAudit]) {
      final category = categoryOf(entity);
      expect(categoryLabel(category), isNot(category), reason: entity);
    }
  });
}
