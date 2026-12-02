-- Row-level security is the second line, not the first (D5, D146; phase 6 design 2.3, review finding
-- RA-1). The review queue names the patient of each held change through patient_of_change (0020,
-- 0024), and logs it with every item it lists and every accept it refuses. The function read the
-- records a change names, and the held creates it falls back to, by ID alone, so the team was left to
-- the policies: on a connection they don't bind, a held change naming another team's record by its
-- ID logged that team's patient on this team's audit chain. Each read now names the transaction's
-- team, as patient_candidates (0009) does, so the queue's own reads hold without the policies. With
-- them, every answer is the one it was. The signature stays, so an API still running the old code
-- through a deploy reads the same answers.
--
-- A transaction with no team (platform scope) reads no record here: nothing calls the function
-- there, and a patient is the team's to name.

set search_path = sineobex, public, extensions;

create or replace function sineobex.patient_of_change(p_entity text, p_record uuid, p_value jsonb) returns uuid
language plpgsql stable as $$
declare
  v_team uuid := sineobex.current_team_id();
  v_patient uuid;
  v_problem uuid;
  v_note uuid;
  v_encounter uuid;
  v_held_create text;
begin
  if p_entity = 'patient' then
    return p_record;
  elsif p_entity = 'patient_alias' then
    select a.patient_id into v_patient from sineobex.patient_aliases a
    where a.team_id = v_team and a.id = p_record;
  elsif p_entity = 'patient_allergy' then
    select a.patient_id into v_patient from sineobex.patient_allergies a
    where a.team_id = v_team and a.id = p_record;
    v_held_create := 'patient_allergy';
  elsif p_entity = 'patient_consent' then
    select c.patient_id into v_patient from sineobex.patient_consents c
    where c.team_id = v_team and c.id = p_record;
  elsif p_entity = 'problem' then
    select pr.patient_id into v_patient from sineobex.problems pr
    where pr.team_id = v_team and pr.id = p_record;
  elsif p_entity = 'id_link' then
    select l.patient_id into v_patient from sineobex.patient_id_links l
    where l.team_id = v_team and l.id = p_record;
  elsif p_entity = 'referral' then
    select r.patient_id into v_patient from sineobex.referrals r
    where r.team_id = v_team and r.id = p_record;
    v_held_create := 'referral';
  elsif p_entity = 'patient_flag_change' then
    select f.patient_id into v_patient from sineobex.patient_flag_changes f
    where f.team_id = v_team and f.id = p_record;
    v_held_create := 'patient_flag_change';
  elsif p_entity = 'problem_note' then
    v_problem := coalesce(
      (select n.problem_id from sineobex.problem_notes n where n.team_id = v_team and n.id = p_record),
      sineobex.as_uuid(p_value ->> 'problemId'));
    return coalesce(
      (select pr.patient_id from sineobex.problems pr where pr.team_id = v_team and pr.id = v_problem),
      (select sineobex.as_uuid(c.value ->> 'patientId') from sineobex.quarantine_items c
       where c.team_id = v_team and c.entity = 'problem' and c.op = 'create' and c.record_id = v_problem
       order by c.received_at desc limit 1));
  elsif p_entity in ('encounter', 'encounter_note', 'note_signoff', 'note_correction', 'note_addendum') then
    if p_entity = 'encounter' then
      v_encounter := p_record;
    elsif p_entity = 'note_addendum' then
      v_encounter := sineobex.as_uuid(p_value ->> 'encounterId');
    else
      v_note := case when p_entity = 'encounter_note' then p_record
                     else sineobex.as_uuid(p_value ->> 'noteId') end;
      v_encounter := coalesce(
        (select n.encounter_id from sineobex.encounter_notes n where n.team_id = v_team and n.id = v_note),
        (select sineobex.as_uuid(c.value ->> 'encounterId') from sineobex.quarantine_items c
         where c.team_id = v_team and c.entity = 'encounter_note' and c.op = 'create' and c.record_id = v_note
         order by c.received_at desc limit 1));
    end if;
    v_patient := coalesce(
      (select e.patient_id from sineobex.encounters e where e.team_id = v_team and e.id = v_encounter),
      (select sineobex.as_uuid(c.value ->> 'patientId') from sineobex.quarantine_items c
       where c.team_id = v_team and c.entity = 'encounter' and c.op = 'create' and c.record_id = v_encounter
       order by c.received_at desc limit 1));
  end if;
  -- An allergy, a referral or a flag change marked entered in error while its create is held too:
  -- the mark's value is a reason and no patient, so the held create names it. After the value's own
  -- patient, so every answer the function gave before stays the same.
  if v_held_create is not null and v_patient is null and sineobex.as_uuid(p_value ->> 'patientId') is null then
    select sineobex.as_uuid(c.value ->> 'patientId') into v_patient from sineobex.quarantine_items c
    where c.team_id = v_team and c.entity = v_held_create and c.op = 'create' and c.record_id = p_record
    order by c.received_at desc limit 1;
  end if;
  -- A scalar value (a set) has no keys; ->> answers null rather than failing.
  return coalesce(v_patient, sineobex.as_uuid(p_value ->> 'patientId'));
end $$;
