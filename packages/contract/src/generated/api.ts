// GENERATED FILE. Do not edit by hand. Regenerate with `pnpm contract:generate`.
export interface paths {
    "/v1/admin/note-types": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Every note type of the team, removed ones too, with its current definition, what is protected in it and any update on offer */
        get: operations["listAdminNoteTypes"];
        put?: never;
        /** Add a note type of the team’s own, blank or a copy, with a reason (recent sign-in) */
        post: operations["createNoteType"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/admin/note-types/{key}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Publish an edit of a note type as its next version, through fixed operations, with a reason (recent sign-in) */
        put: operations["publishNoteType"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/admin/note-types/{key}/archive": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Remove a note type from new notes, with a reason (recent sign-in); every version still reads */
        post: operations["archiveNoteType"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/admin/note-types/{key}/history": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Every act on a note type, oldest first, with who, when, whose version and why */
        get: operations["getNoteTypeHistory"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/admin/note-types/{key}/restore": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Restore a removed note type at the version it is at, with a reason (recent sign-in) */
        post: operations["restoreNoteType"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/admin/note-types/{key}/take-update": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Take the platform’s newer version of a note type, in place or as a new one, with a reason (recent sign-in) */
        post: operations["takeNoteTypeUpdate"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/admin/preset-order/flag": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Put a tier’s active flags in the order sent, each at the version its list showed, with a reason (recent sign-in) */
        post: operations["reorderFlags"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/admin/presets/{kind}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Every preset of a kind, archived ones too, with what names each and any update on offer */
        get: operations["listPresets"];
        put?: never;
        /** Add a preset of the team’s own, with a reason (recent sign-in) */
        post: operations["createPreset"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/admin/presets/{kind}/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Give a preset its next version, with a reason (recent sign-in); what is fixed at creation stays */
        put: operations["editPreset"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/admin/presets/{kind}/{id}/archive": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Archive a preset no active preset names, with a reason (recent sign-in); nothing is deleted */
        post: operations["archivePreset"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/admin/presets/{kind}/{id}/history": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Every act on a preset, oldest first, with who, when and why, and the body of its version */
        get: operations["getPresetHistory"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/admin/presets/{kind}/{id}/restore": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Restore an archived preset at the version it is at, with a reason (recent sign-in) */
        post: operations["restorePreset"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/admin/presets/{kind}/{id}/take-update": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Take the platform’s newer version of a preset, in place or as a new preset, with a reason (recent sign-in) */
        post: operations["takePresetUpdate"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/devices": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Register this phone’s key for the current team */
        post: operations["registerDevice"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/devices/{deviceId}/quarantine": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Hand over unsynced changes after the user lost access; a Program Admin reviews them
         * @description Signed with the device key instead of a sign-in, so it works after the user was removed. The signature covers the canonical JSON of `payload`.
         */
        post: operations["uploadQuarantine"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/devices/{deviceId}/status": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Whether this phone must wipe, and whether its user still has access
         * @description Signed with the device key instead of a sign-in, so it works after the user was removed. The signature covers the canonical JSON of `payload`.
         */
        post: operations["deviceStatus"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/devices/{deviceId}/wiped": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Report that this phone deleted its data and key for the team
         * @description Signed with the device key instead of a sign-in, so it works after the user was removed. The signature covers the canonical JSON of `payload`.
         */
        post: operations["confirmWiped"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/encounters/{encounterId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * A visit as the reader may see it: its notes laid out for reading, and what hangs off them
         * @description Built on the sync read’s rules (lifecycle 5.1, 6.4): what the reader may not see is absent, never blanked. Every record returned is logged.
         */
        get: operations["getEncounter"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/encounters/{encounterId}/attest": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Attest the visit’s signed notes that wait for attestation, all or nothing
         * @description Lifecycle 5.4. The same body as a co-sign: every note of the visit that waits for attestation and that the caller may act on, each with the contentHash of the visit read. Each attestation names the note’s current signature. A refusal names its notes in error.details.noteIds: 403 is_author, is_signer, cannot_attest or cannot_see_all (logged); 409 not_waiting or content_changed. A refusal about the caller is logged even when a 409 is answered.
         */
        post: operations["attestEncounter"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/encounters/{encounterId}/cosign": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Co-sign the visit’s notes that wait for a co-signer, all or nothing
         * @description Lifecycle 5.3. The list holds every Medical note of the visit that waits for a co-signer and that the caller may act on, each with the contentHash of the visit read. A refusal names its notes in error.details.noteIds: 403 is_author, cannot_sign or cannot_see_all (logged); 409 not_waiting or content_changed, and the screen loads the visit again. A refusal about the caller is logged even when a 409 is answered.
         */
        post: operations["cosignEncounter"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/encounters/{encounterId}/ems-handoff": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * The visit’s EMS handoff as a PDF, stamped with who exported it and when
         * @description Lifecycle 5.7. Needs patients.view and a recent sign-in (else 403 reauth_required), and the reader must be able to read the visit’s Red flags note (else 403 cannot_see_red_flags, logged). Its header names the patient by preferred name, with their age in years and their allergies as the reader’s chart shows them, never the legal name or the birth date. Built from the forms part’s handoffLines over what the reader may see, with no treatment record, sensitive exam or sensitive diagnosis for any reader; each note that holds something is in it, drafts too, marked with its state. 404 no_handoff when EMS was not activated. Never cached; the file name holds no patient details. Logged as ems_handoff.exported.
         */
        get: operations["getEmsHandoff"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/forms/note-types": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * The team’s note types, each at its newest version
         * @description Any member of the team. Installs the platform’s presets the team does not hold yet first, and audits that install when it writes; the list itself holds no patient data and is not audited.
         */
        get: operations["listNoteTypes"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/forms/note-types/{key}/{version}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * One version of a note type, resolved. It never changes, so it may be kept
         * @description Any member of the team. Holds no patient data and is not audited.
         */
        get: operations["getNoteTypeDefinition"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/health": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Liveness, database reachability and whether this is a demo deployment */
        get: operations["getHealth"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/inventory/alerts": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * The open stock alerts the caller is shown, on the portal or a phone
         * @description surface=portal needs inventory.view; surface=phone is open to every member. The open alerts alertVisibleTo gives the caller shown on that surface now (design 5.6), newest first: bag, item, kind and since when, and on the portal the balance and who was out with the bag. onRun says whether the caller is on an outing under way, the same whether or not an alert waits for them. Names no patient, so nothing is logged.
         */
        get: operations["listStockAlerts"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/inventory/counts": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Set a location up with its first count, or correct its count
         * @description Needs inventory.manage; a correction also needs team.manage_users (PL-31), asked before anything is read. Under the team lock each line’s balance is read and one row of counted − balance written, a line that matches as a row of 0. The same act sent again answers its balances and writes nothing more; an id another act holds is 409 id_taken. 404 for a location the team does not hold; 409 already_set_up for a set-up of a location set up since the form opened, not_set_up for a correction of one never set up; 422 item_unknown, reason_invalid (a correction’s reason is 3 to 300 characters, a set-up has none) and count_out_of_range. Logged as inventory.set_up, or inventory.recounted with each line’s before and after and never the reason.
         */
        post: operations["recordCount"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/inventory/field-bundle": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * What a phone holds to choose where an order’s supplies come from
         * @description Needs encounters.chart or inventory.view (D164). The team’s outings whose service date is the server’s UTC date or a day either side, each with its lead, members and bags; the active bags the caller owns; and for each bag those name, the items it lists, each with whether it holds any. No number. Names no patient, so nothing is logged.
         */
        get: operations["getFieldBundle"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/inventory/locations": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Team stock and every bag, with owner, set-up state, Recount due, items and open alerts
         * @description Needs inventory.view. Team stock first, then every bag preset A–Z, archived ones included. Each location’s open alerts are those alertVisibleTo shows the caller on the portal now (none while they are on a run). Names no patient, so nothing is logged.
         */
        get: operations["listInventoryLocations"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/inventory/locations/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        /**
         * Give a bag an owner, who carries it themselves, or take the owner away
         * @description Needs team.manage_presets. A bag is added, renamed and removed by the preset routes, not here. 404 for a location the team does not hold; 409 team_stock_fixed for team stock; 422 owner_not_member for someone who is not an active member. Setting the owner a bag already has writes nothing. Logged as inventory.bag_owner_set.
         */
        patch: operations["setBagOwner"];
        trace?: never;
    };
    "/v1/inventory/locations/{id}/items/{itemId}/not-carried": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Take an item off a location’s list, with what is left of it
         * @description Needs inventory.manage and team.manage_users, as a correction (PL-31). One not_carried row of −its balance, counted 0, with the reason kept on it. The same act sent again answers the stock and writes nothing more; an id another act holds is 409 id_taken. 404 for a location the team does not hold or an item it never held there; 422 reason_invalid. Logged as inventory.not_carried with the item and its balance before, never the reason.
         */
        post: operations["markNotCarried"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/inventory/locations/{id}/stock": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * What a location holds: its items A–Z with balance, minimum and open alerts
         * @description Needs inventory.view. The items the location carries, and any other whose balance is not 0, shown as not carried; each with its balance, its minimum while minimums are on and the bag carries it, and the open alerts alertVisibleTo shows the caller on the portal. A bag nothing has moved at holds nothing. 404 for a location the team does not hold. Names no patient, so nothing is logged.
         */
        get: operations["getLocationStock"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/inventory/movements": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * The supply log: every movement, filtered, a page of whole days at a time
         * @description Needs inventory.view. Who, where, what, how many, why and when, newest first, by UTC day; a count’s note with it. A dispense or void names its visit and order only to a caller who may read that order; one they may not, and the count_absorbed that followed one, is shown by its location, item, quantity, reason and day only, after that day’s other lines (CO-19). A page that showed a visit is logged as inventory.log_viewed with every patient it showed, and is refused when that event cannot be written.
         */
        get: operations["listMovements"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/inventory/outings": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * The outings of a day: who goes out, who leads, and the bags they take
         * @description Needs routes.view. The team’s outings whose service date is the day asked, as they were made, each with its lead, its members A–Z, its bags in the order a phone offers them and its end. Names no patient, so nothing is logged.
         */
        get: operations["listOutings"];
        put?: never;
        /**
         * Send bags out on a day, with who goes and who leads
         * @description Needs routes.manage. One to three members, the lead among them, each an active member whose role holds routes.view; the bags in the order a phone offers them, none when supplies come from team stock. The same form sent again answers the outing it made and writes nothing more; an id another act holds is 409 id_taken. 422 team_size, lead_not_member and member_not_field; 404 for a bag the team does not hold; 409 bag_archived, and bag_taken for a bag out on another outing that day. Logged as inventory.outing_created with its day, lead, members and bags, never its name.
         */
        post: operations["createOuting"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/inventory/outings/{id}/end": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * End an outing: its bags are back
         * @description Needs routes.manage, or routes.view for the outing’s own lead; anyone else is refused routes.manage, logged. Its members are on the run no more, for their stock alerts, from now (TM-37). An outing its sender already ended answers as ended; one someone else ended is 409 already_ended. 404 for an outing the team does not hold. Logged as inventory.outing_ended.
         */
        post: operations["endOuting"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/inventory/receipts": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Receive supplies into team stock
         * @description Needs inventory.manage. Team stock gains each line. The same act sent again answers its balances and writes nothing more; an id another act holds is 409 id_taken. 422 item_unknown for an item that is not one of the team’s active supplies. Logged as inventory.received.
         */
        post: operations["receiveStock"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/inventory/restocks": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Restock a bag, from team stock or from outside
         * @description Needs inventory.manage. From team stock, team stock gives each line and the bag gains it; from outside, the bag gains it alone. The same act sent again answers its balances and writes nothing more; an id another act holds is 409 id_taken. 404 for a bag the team does not hold; 409 bag_archived; 422 item_unknown for an item that is not one of the team’s active supplies. Logged as inventory.restocked.
         */
        post: operations["restockBag"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/me": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** The signed-in person, their teams, and what they still need to do before using one */
        get: operations["getMe"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/me/acknowledgements": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Accept the Terms of Use or the confidentiality acknowledgement */
        post: operations["acceptAcknowledgement"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/me/counts": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * The numbers Home shows: notes to finish, the queues, the team’s incomplete notes, supplies to restock
         * @description Lifecycle 5.6, 9.9; phase 6 design 7, 8.7. Any member may ask. Each number is the length of the list it stands for, and a number for a list the caller may not open is absent: stockAlerts, the phone’s alert list, is open to every member, so every member gets it. Names no patient, so it logs none.
         */
        get: operations["getHomeCounts"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/me/notes-to-finish": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * The drafts the caller acts as the author of, with whether each is overdue
         * @description Lifecycle 3.9, 5.6. Needs encounters.chart. The server’s drafts only; the phone merges the ones it holds. Overdue is worked out when read: more than 24 hours since the visit started, or since the server received it when its start was not verified. An empty draft is not listed. Logged with the patients shown.
         */
        get: operations["getNotesToFinish"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/notes/{noteId}/assign": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Put another clinician in the place of a note’s author who has left the team
         * @description Lifecycle 3.8, 5.5. Needs team.manage_users and a recent sign-in. 409 author_active while whoever acts as the author is an active member; 422 assignee_not_member, assignee_cannot_chart, credential_too_low (below the rank the note was signed under, or for an unsigned note its author’s last credential) or cannot_see_all (the note holds an answer the assignee’s role cannot see). The reason is stored, not logged.
         */
        post: operations["assignNote"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/notes/{noteId}/assignees": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Who may be put in the place of a note’s author who has left the team
         * @description Lifecycle 3.8, 5.5, 9.12. Needs team.manage_users; a read, so no recent sign-in (the assignment asks for one). Every active member the assign route would take, by its own rule (mayAssign), so a picker lists exactly them. 409 author_active while whoever acts as the author is an active member; 404 for a note the team does not have or the caller may not read. Logged as note.assignees_viewed on the note.
         */
        get: operations["getNoteAssignees"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/owner/teams": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Every team, with its Program Admins (platform owners only) */
        get: operations["ownerListTeams"];
        put?: never;
        /** Create a team. A community health worker preset role is added to it. */
        post: operations["ownerCreateTeam"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/owner/teams/{teamId}/members/{membershipId}/remove": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Remove anyone from a team, including a Program Admin */
        post: operations["ownerRemoveMember"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/owner/teams/{teamId}/program-admins": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Appoint a team's Program Admin */
        post: operations["ownerAppointProgramAdmin"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/owner/teams/{teamId}/status": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Suspend or reinstate a team. A suspended team cannot reach any data. */
        post: operations["ownerSetTeamStatus"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/patients/{patientId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** A patient’s chart, as the role may see it. A merged ID answers the kept chart. */
        get: operations["getPatient"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/patients/{patientId}/corrections": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Correct a legal name or birth date with a reason, or record a declined amendment request */
        post: operations["correctIdentity"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/patients/{patientId}/flag-changes/{changeId}/entered-in-error": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Mark a flag change of the chart entered in error, once, with a reason
         * @description Needs patients.edit, and the change’s author or a Program Admin (team.manage_users), else 403, logged; 404 for a change the patient’s chart does not hold, and for a change of a flag the role may not see, which is logged, so the answer tells nothing of the flag; 409 already_marked.
         */
        post: operations["markFlagChangeInError"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/patients/{patientId}/flags": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Set or clear a flag on the patient, with a reason. A retry of the same form gets the first answer.
         * @description Needs patients.view and patients.edit. The refusals: 404 for a patient the team does not hold; 422 unknown_flag, then reason_invalid; 403 for a flag the role may not see, logged; 409 archived for a set of a flag no longer on the team’s list (a clear is taken), and id_taken for an ID another change holds.
         */
        post: operations["setPatientFlag"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/patients/{patientId}/history": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Every recorded value of the chart’s fields, old and new, with who and how */
        get: operations["getPatientHistory"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/patients/{patientId}/id-link": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** The patient’s Street Medicine ID cards: active links with their URLs, and history */
        get: operations["getIdLinks"];
        put?: never;
        /** Make a new card. Every active card of the patient stops working. */
        post: operations["issueIdLink"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/patients/{patientId}/timeline": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * The patient’s earlier visits, 50 at a time, after the last one shown
         * @description The chart carries the first 50 (lifecycle 5.2). A merged ID answers its group. Each visit lists the notes the reader may see, by type and state only.
         */
        get: operations["getPatientTimeline"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/patients/charts": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Charts for the phone’s 24-hour cache, with every redirect that touches them. Gzipped. */
        post: operations["fetchCharts"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/patients/index": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * The team search index for a phone, a page at a time. Field roles only. Gzipped.
         * @description Needs patients.view and one of patients.edit, encounters.chart, checkins.create; otherwise 403 index_not_permitted, and the phone deletes any index it holds. `have` equal to the current version answers `unchanged`. No legal name, no token, and of clinical content only the current flags, a sensitive one only for a reader who sees sensitive problems (projection idx1+sens).
         */
        post: operations["downloadTeamIndex"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/patients/match": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Patients who may be the person being registered, before the chart is created */
        post: operations["matchPatients"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/patients/search": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Find patients by name, street name, description or birth date. Logged with the patients shown.
         * @description A name, or a full birth date; a year needs a name with it, and flags narrow either. Not paged: past 50 the screen asks for more letters or a birth year. The search text is never logged, nor a flag searched by: only how many.
         */
        post: operations["searchPatients"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/permissions": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Every permission a role can hold, with a plain description */
        get: operations["listPermissions"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/presets": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** The team’s presets changed since a revision, for the phone’s copy (any member) */
        get: operations["pullPresets"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/presets/flags": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * The team’s active flags the caller may see, for the portal’s Flags panel and search filters
         * @description Needs patients.view. A sensitive flag only for a role that sees sensitive problems. The phone reads every flag from GET /v1/presets instead, for its own copy of the rule.
         */
        get: operations["listFlags"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/problems/{problemId}/merge": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Merge this entry into another; both histories and notes stay */
        post: operations["mergeProblems"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/problems/{problemId}/reverse": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Set a Resolved problem back to Ongoing, with a reason; then offers entries to merge into it */
        post: operations["reverseResolvedProblem"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/sync/push": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Send change entries; get a receipt for each (accepted with hash, rejected with reason, or conflict)
         * @description Each change commits in its own transaction with its audit entry. A change ID the server already has gets its stored receipt again, so retries never apply twice. Changes without a result were not processed.
         */
        post: operations["syncPush"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/sync/records": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * The server’s copy of records, with each field’s version, for records a phone holds open
         * @description Each kind of record needs its read permission: encounters, notes and what hangs off a note (sign-offs, addenda, corrections) and orders encounters.chart; patient records, referrals, flag changes and patient alerts patients.view; problems and their notes patients.view with encounters.chart or billing.view_codes. What the reader may not see is reported missing, like a record the team doesn’t have: a sensitive problem the role can’t see, a note they may not read with its sign-offs, addenda and corrections, a correction to an answer hidden from them, a change of a flag the role can’t see, an order whose item, bundle or note they may not read, and a sensitive patient alert not their own. A note they may read lists only the answers they may see, each with its version; a hidden one leaves no key. A flag change marked entered in error carries its reasons only to its author and to holders of team.manage_users, and a voided order its reason the same way.
         */
        post: operations["fetchRecords"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/team/attestation-queue": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * The team’s visits with notes that wait for attestation, oldest first
         * @description Lifecycle 5.4. Needs encounters.chart and a credential that attests; else 403 cannot_attest, logged. One row per visit with its waiting notes, each with canAct false when the caller may not act on it (an answer they may not see, or their own note). A note the caller may not read is absent. Logged with the patients shown.
         */
        get: operations["getAttestationQueue"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/team/audit/search": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Search the audit log by person, patient, action and time. The search itself is logged. */
        post: operations["searchAudit"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/team/audit/verify": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Recompute every hash in the team's audit chain */
        post: operations["verifyAuditChain"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/team/cosign-queue": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * The team’s visits with notes that wait for a co-signature, oldest first
         * @description Lifecycle 5.4. Needs encounters.chart and a credential that signs; else 403 cannot_sign, logged. One row per visit with its waiting notes, each with canAct false when the caller may not act on it (an answer they may not see, or their own note). A note the caller may not read is absent. Logged with the patients shown.
         */
        get: operations["getCosignQueue"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/team/devices": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Every phone on the team, with sync status, clock flag and unsynced counts */
        get: operations["listDevices"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/team/devices/{deviceId}/wipe": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Remotely wipe a lost or stolen phone; its unsynced data is lost */
        post: operations["wipeDevice"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/team/duplicates": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Pairs of charts that may be the same person, oldest flagged first */
        get: operations["listDuplicates"];
        put?: never;
        /** Report two charts that are the same person, for a reviewer to decide */
        post: operations["flagDuplicate"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/team/duplicates/{pairId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Both charts of a pair side by side, with what matched and earlier decisions */
        get: operations["getDuplicatePair"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/team/duplicates/{pairId}/decision": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Merge, keep separate or not sure, with a comment
         * @description Carries the versions the reviewer saw: 409 pair_changed {versions} when either chart changed or was merged since; 409 already_decided for a decided pair, unless not sure.
         */
        post: operations["decideDuplicate"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/team/field-reviews": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Fields where two values were recorded, that the signed-in person may decide */
        get: operations["listFieldReviews"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/team/field-reviews/{reviewId}/decision": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Keep the chart’s value or an alternate. Legal name and birth date need an admin and a comment. */
        post: operations["decideFieldReview"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/team/incomplete-notes": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Every draft of the team, with its author, whether they are still a member, and whether it is overdue
         * @description Lifecycle 3.9, 5.6. Needs team.manage_users. `author` (a user ID) keeps the drafts that person acts as the author of. A note the caller may not read and an empty draft are not listed. Logged with the patients shown.
         */
        get: operations["getIncompleteNotes"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/team/members": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Everyone on the team, active and removed */
        get: operations["listMembers"];
        put?: never;
        /** Invite a person with a role and credential (Program Admins can only be appointed by owners) */
        post: operations["inviteMember"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/team/members/{membershipId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["getMember"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/team/members/{membershipId}/credential": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Change a credential. Moving up takes effect only with the new credential's fields filled in. */
        put: operations["changeMemberCredential"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/team/members/{membershipId}/history": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Every role, credential and status change for one membership, with reasons */
        get: operations["getMemberHistory"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/team/members/{membershipId}/remove": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Remove a person. Their sessions stop working at once; their phone's data is handled at next contact. */
        post: operations["removeMember"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/team/members/{membershipId}/role": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Change a role, with a reason that is logged */
        put: operations["changeMemberRole"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/team/merges": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Recent merges, newest first */
        get: operations["listMerges"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/team/merges/{mergeId}/undo": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Undo a merge, with a comment. Each chart gets its own ID cards back. */
        post: operations["undoMerge"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/team/notices": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Things the signed-in person should look at, without patient details */
        get: operations["listNotices"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/team/notices/{noticeId}/read": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["markNoticeRead"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/team/orders-to-review": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Flagged and overridden orders the caller may read, newest first, a page at a time
         * @description Needs team.view_audit. Each order the server flagged when it took it, or whose orderer overrode an allergy stop, that the order read rule gives the caller: its IDs, flags, author and time, never a reason (neither the override’s nor a void’s). An order the rule hides from the caller is left out of their list. Logged as order.review_viewed with every patient the page names, and refused when that event cannot be written.
         */
        get: operations["listOrdersToReview"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/team/problem-reversals": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Problems staff marked Resolved by mistake, waiting for an admin */
        get: operations["listProblemReversals"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/team/problem-reversals/{problemId}/decline": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Decline a request with a reason; the entry stays a separate problem */
        post: operations["declineProblemReversal"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/team/quarantine": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Changes from phones whose user lost access, waiting for review, a page at a time */
        get: operations["listQuarantine"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/team/quarantine/{itemId}/decision": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Accept a quarantined change onto the chart, or reject it with a reason */
        post: operations["decideQuarantine"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/team/roles": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Standard roles and this team's custom roles */
        get: operations["listRoles"];
        put?: never;
        /** Create a custom role from existing permissions */
        post: operations["createRole"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/team/roles/{roleId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Change a custom role. Standard roles cannot be changed. */
        put: operations["updateRole"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/team/roles/{roleId}/archive": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Archive a custom role nobody holds */
        post: operations["archiveRole"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/v1/time": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Server time, used by the phone to measure its clock offset (module 9) */
        get: operations["getServerTime"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
}
export type webhooks = Record<string, never>;
export interface components {
    schemas: {
        Acknowledgement: {
            /** @enum {string} */
            kind: "terms_of_use" | "confidentiality";
            version: string;
        };
        AddendumView: {
            author: components["schemas"]["UserRef"];
            clockVerified: boolean;
            credential: components["schemas"]["Credential"];
            /** Format: uuid */
            id: string;
            /** Format: uuid */
            noteId: string | null;
            text: string;
            /** Format: date-time */
            writtenAt: string;
        };
        /** @enum {string} */
        AllergyCategory: "drug" | "food" | "environment" | "other" | "unknown";
        /** @enum {string} */
        AllergyScreen: "not_asked" | "none_known";
        /** @enum {string} */
        AllergySeverity: "mild" | "moderate" | "severe" | "unknown";
        AllergySummary: {
            count: number;
            screen: components["schemas"]["AllergyScreen"];
            severe: boolean;
        };
        AppointAdmin: {
            credential?: components["schemas"]["Credential"];
            credentialFields?: components["schemas"]["CredentialFields"];
            displayName: string;
            /** Format: email */
            email: string;
        };
        ArchiveNoteType: {
            /** @description The version you opened: any other is refused as stale, with the current one */
            baseVersion: number;
            /** @description Why, in a few words: 3 to 300 characters. Kept in the history, never in the audit log. */
            reason: string;
        };
        ArchivePreset: {
            /** @description The version you opened: any other is refused as stale, with the current one */
            baseVersion: number;
            /** @description Why, in a few words: 3 to 300 characters. Kept in the history, never in the audit log. */
            reason: string;
        };
        AssignInput: {
            /** @description Why, in a few words. Logged. */
            reason: string;
            /**
             * Format: uuid
             * @description The clinician who will act as the note’s author
             */
            toUserId: string;
        };
        AttestationView: {
            attending: components["schemas"]["UserRef"];
            /** Format: date-time */
            attestedAt: string;
            /** Format: uuid */
            id: string;
            /** Format: uuid */
            signoffId: string;
            statementVersion: string;
        };
        AuditEntry: {
            action: string;
            actor: {
                displayName: string | null;
                role: string | null;
                /** Format: uuid */
                userId: string | null;
            };
            details: {
                [key: string]: unknown;
            };
            /** Format: uuid */
            deviceId: string | null;
            /** Format: date-time */
            deviceTime: string | null;
            entity: string | null;
            entityId: string | null;
            id: string;
            ip: string | null;
            /** Format: date-time */
            occurredAt: string;
            /** Format: uuid */
            patientId: string | null;
            seq: string;
        };
        AuditPage: {
            entries: components["schemas"]["AuditEntry"][];
            nextBeforeId: string | null;
        };
        AuditSearch: {
            actionPrefix?: string;
            /** Format: uuid */
            actorUserId?: string;
            beforeId?: string;
            /** Format: date-time */
            from?: string;
            /** @default 50 */
            limit: number;
            /** Format: uuid */
            patientId?: string;
            /** Format: date-time */
            to?: string;
        };
        BirthInput: {
            /**
             * Format: date
             * @description With precision day
             */
            date?: string;
            precision: components["schemas"]["BirthPrecision"];
            /** @description With year or estimated */
            year?: number;
        };
        /** @enum {string} */
        BirthPrecision: "day" | "year" | "estimated";
        BirthQuery: {
            day?: number;
            month?: number;
            year: number;
        };
        BirthView: {
            /**
             * Format: date
             * @description A calendar date, YYYY-MM-DD
             */
            date?: string;
            precision: components["schemas"]["BirthPrecision"];
            year?: number;
        };
        ChainCheck: {
            checked: number;
            firstBadSeq: number | null;
            ok: boolean;
            problem: string | null;
        };
        ChangeCredential: {
            credential: components["schemas"]["Credential"];
            credentialFields?: components["schemas"]["CredentialFields"];
            /** @description Why, in a few words. Logged. */
            reason: string;
        };
        /** @enum {string} */
        ChangeEntity: "encounter" | "encounter_note" | "audit" | "patient" | "patient_alias" | "patient_allergy" | "patient_consent" | "problem" | "problem_note" | "id_link" | "note_signoff" | "note_addendum" | "note_correction" | "referral" | "patient_flag_change" | "encounter_order" | "patient_alert";
        ChangeRole: {
            /** @description Why, in a few words. Logged. */
            reason: string;
            /** Format: uuid */
            roleId: string;
        };
        ChartBundle: {
            charts: components["schemas"]["PatientChart"][];
            missing: string[];
            /** @description Every live redirect into or out of the requested IDs and the returned groups */
            redirects: components["schemas"]["PatientRedirect"][];
        };
        /** @description A flag as the team holds it now */
        ChartFlag: {
            /** @description No longer on the team’s list: it stays on the patient, and is never offered to be set */
            archived: boolean;
            color: components["schemas"]["FlagColor"];
            /** @description The colour’s plain name, shown before the flag’s own */
            colorName: string;
            /** Format: uuid */
            flagId: string;
            name: string;
            rank: number;
            tier: components["schemas"]["FlagTier"];
        };
        /** @description The patient’s current flags and their history, as the reader may see them: a sensitive flag only for a reader who sees sensitive problems, and every change of a flag hidden from them left out. Sent with every chart; a chart without it holds none */
        ChartFlags: {
            /** @description Every change the reader may see, oldest first: by its time, then ID */
            history: components["schemas"]["FlagHistoryRow"][];
            /** @description The risk level, or none */
            primary: components["schemas"]["ChartFlag"] | null;
            /** @description The conditions, by rank, then name, then ID */
            secondary: components["schemas"]["ChartFlag"][];
        };
        ConsentView: {
            /** @enum {string} */
            decision: "given" | "unable" | "acknowledged" | "declined" | "not_offered";
            /** Format: uuid */
            id: string;
            /** @enum {string} */
            kind: "care_and_record" | "privacy_notice";
            /** @enum {string} */
            method: "verbal" | "written" | "not_applicable";
            /** Format: date-time */
            recordedAt: string;
            recordedBy: components["schemas"]["UserRef"];
        };
        /** @description The values are in the read model, under the answers */
        CorrectionView: {
            clockVerified: boolean;
            /** Format: date-time */
            correctedAt: string;
            corrector: components["schemas"]["UserRef"];
            credential: components["schemas"]["Credential"];
            fields: string[];
            /** Format: uuid */
            id: string;
            /** @enum {string} */
            outcome: "corrected" | "declined" | "no_change" | "draft_edit" | "not_author";
            reason: string;
            requestedByPatient: boolean;
        };
        CountBody: {
            /**
             * Format: uuid
             * @description The act’s ID, made once per form (D115): the same act sent again writes nothing more
             */
            id: string;
            /**
             * @description setup: the location’s first count, once. correction: a count of a location set up, with a reason
             * @enum {string}
             */
            kind: "setup" | "correction";
            lines: {
                /** @description In the item’s unit */
                counted: number;
                /** Format: uuid */
                itemId: string;
            }[];
            /**
             * Format: uuid
             * @description The location counted; null for team stock
             */
            locationId: string | null;
            /** @description A correction’s, and only a correction’s */
            reason?: string | null;
        };
        /** @description A copy ({title, copyOf, reason}) or a blank note type ({title, kinds, group, reason}): one section, Notes, holding one text field, Notes */
        CreateNoteType: {
            /**
             * @description A note type the team holds, copied at its current version with its kinds, group, sensitivity and marks; else a blank one with kinds and group
             * @example wound_care
             */
            copyOf?: string;
            /**
             * @description Where the timeline files its notes
             * @enum {string}
             */
            group?: "clinical" | "psych" | "social" | "outreach" | "harm_reduction" | "wound";
            /** @description Medical, Non-Medical or both: which visits offer it. It is Medical exactly when it is medical alone */
            kinds?: ("medical" | "non_medical")[];
            /** @description Why, in a few words: 3 to 300 characters. Kept in the history, never in the audit log. */
            reason: string;
            /** @description 1 to 80 characters, with no space before or after */
            title: string;
        };
        CreateNoteTypeResult: {
            /** @description The new note type’s key: t_ and 12 hex characters */
            key: string;
            /** @enum {number} */
            version: 1;
        };
        CreatePreset: {
            /** @description The preset in its kind’s shape (@sineobex/presets), checked against that shape and the team’s other presets */
            body: unknown;
            /** @description Why, in a few words: 3 to 300 characters. Kept in the history, never in the audit log. */
            reason: string;
        };
        CreatePresetResult: {
            /** Format: uuid */
            id: string;
            /** @description The team’s revision this write took: a phone’s next pull gets the change */
            revision: number;
            /** @enum {number} */
            version: 1;
        };
        CreateTeam: {
            name: string;
        };
        /** @enum {string} */
        Credential: "attending" | "resident" | "np" | "pa" | "student" | "chw" | "none";
        CredentialFields: {
            licenseNumber?: string;
            licenseState?: string;
            npi?: string;
            program?: string;
            school?: string;
            supervisingAttending?: string;
            supervisingPhysician?: string;
        };
        DecideDuplicate: {
            /** @description Why, in a few words. Logged. */
            comment: string;
            /** @enum {string} */
            decision: "merge" | "keep_separate" | "not_sure";
            /** @description Not sure only: shown to field staff on both charts */
            fieldNote?: string;
            /**
             * Format: uuid
             * @description Merge only: the chart that is kept
             */
            survivorId?: string;
            /** @description The versions the reviewer saw */
            versions: {
                a: number;
                b: number;
            };
        };
        DecideFieldReview: {
            baseVersion: number;
            /** @description Required for legal name and birth */
            comment?: string;
            /** @description The alternate kept */
            historyId?: string;
            /** @enum {string} */
            keep: "current" | "alternate";
        };
        DecideQuarantine: {
            /** @enum {string} */
            decision: "accept" | "reject";
            /** @description Why, in a few words. Logged. */
            reason: string;
        };
        DeclineReversal: {
            /** @description Why, in a few words. Logged. */
            reason: string;
        };
        Device: {
            /** Format: uuid */
            id: string;
            /** Format: date-time */
            registeredAt: string;
            status: components["schemas"]["DeviceStatus"];
        };
        /** @enum {string} */
        DeviceStatus: "active" | "wipe_requested" | "wiped";
        DeviceStatusResult: {
            /**
             * @description removed: the user lost access to the team; upload unsynced work to quarantine, then wipe
             * @enum {string}
             */
            access: "active" | "removed";
            /** Format: date-time */
            serverTime: string;
            status: components["schemas"]["DeviceStatus"];
        };
        DuplicateDecisionResult: {
            merge: components["schemas"]["MergeView"] | null;
            pair: components["schemas"]["DuplicatePairSummary"];
        };
        DuplicateDecisionView: {
            comment: string;
            /** Format: date-time */
            decidedAt: string;
            decidedBy: components["schemas"]["UserRef"];
            /** @enum {string} */
            decision: "merge" | "keep_separate" | "not_sure" | "undo_merge" | "flagged_by_staff";
            /** Format: uuid */
            id: string;
            /** Format: uuid */
            mergeId: string | null;
            /** Format: uuid */
            survivorId: string | null;
        };
        DuplicateHint: {
            /** @description The reviewer’s Not sure note, shown to field staff */
            note: string | null;
            status: components["schemas"]["DuplicateHintStatus"];
        };
        /** @enum {string} */
        DuplicateHintStatus: "open" | "not_sure";
        DuplicatePage: {
            /**
             * Format: uuid
             * @description Pass as afterId for the next page; null on the last
             */
            nextAfterId: string | null;
            pairs: components["schemas"]["DuplicatePairSummary"][];
        };
        DuplicatePairDetail: {
            a: components["schemas"]["PairSide"];
            b: components["schemas"]["PairSide"];
            compared: {
                field: string;
                same: boolean;
            }[];
            decisions: components["schemas"]["DuplicateDecisionView"][];
            pair: components["schemas"]["DuplicatePairSummary"];
        };
        DuplicatePairSummary: {
            a: components["schemas"]["PairPatient"];
            b: components["schemas"]["PairPatient"];
            band: components["schemas"]["MatchBand"];
            /** @description The creator saw this match at intake and said "Not them" */
            creatorDismissed: boolean;
            /** Format: date-time */
            decidedAt: string | null;
            /** Format: date-time */
            firstFlaggedAt: string;
            /** Format: uuid */
            id: string;
            /** Format: date-time */
            lastFlaggedAt: string;
            note: string | null;
            reasons: components["schemas"]["MatchReason"][];
            score: number;
            sources: components["schemas"]["DuplicateSource"][];
            status: components["schemas"]["DuplicateStatus"];
        };
        /** @enum {string} */
        DuplicateSource: "sync" | "edit" | "merge_rematch" | "correction" | "staff_report";
        /** @enum {string} */
        DuplicateStatus: "open" | "not_sure" | "keep_separate" | "merged" | "superseded";
        EditPreset: {
            /** @description The version you opened: any other is refused as stale, with the current one */
            baseVersion: number;
            /** @description The preset in its kind’s shape (@sineobex/presets), checked against that shape and the team’s other presets */
            body: unknown;
            /** @description Why, in a few words: 3 to 300 characters. Kept in the history, never in the audit log. */
            reason: string;
        };
        EditPresetResult: {
            /** @description The team’s revision this write took: a phone’s next pull gets the change */
            revision: number;
            version: number;
        };
        /** @enum {string} */
        EncounterKind: "medical" | "non_medical";
        EndOutingBody: {
            /**
             * Format: uuid
             * @description The end’s ID, made once per form. An end stores none: the same end sent again finds the outing ended by its sender and answers it
             */
            id: string;
        };
        ErrorResponse: {
            error: {
                code: string;
                details?: {
                    [key: string]: unknown;
                };
                message: string;
            };
        };
        FetchCharts: {
            patientIds: string[];
            /** @enum {string} */
            reason: "opened" | "refresh";
        };
        FetchRecords: {
            records: components["schemas"]["RecordRef"][];
        };
        FetchRecordsResult: {
            missing: components["schemas"]["RecordRef"][];
            records: components["schemas"]["RecordSnapshot"][];
        };
        FieldBundle: {
            /** @description Each bag the outings or ownBagIds name, A–Z, with the items it lists */
            bags: components["schemas"]["FieldBundleBag"][];
            /** @description By service date, then as they were made */
            outings: components["schemas"]["Outing"][];
            /** @description The active bags the caller owns, A–Z: each carried by its owner on a day no outing takes it (BM-101) */
            ownBagIds: string[];
            /**
             * @description The server’s UTC date: the outings are of it and of the day either side
             * @example 2026-10-20
             */
            serverDate: string;
        };
        FieldBundleBag: {
            /**
             * Format: uuid
             * @description The bag preset, whose ID is its location’s
             */
            bagId: string;
            /** @description The items it lists (carries), by item ID: one it no longer carries is not among them */
            items: components["schemas"]["FieldBundleItem"][];
            /** @description The bag’s name now */
            name: string;
            /**
             * @description The bag preset’s
             * @enum {string}
             */
            state: "active" | "archived";
        };
        FieldBundleItem: {
            /** @description The bag holds one or more now */
            inStock: boolean;
            /** Format: uuid */
            itemId: string;
        };
        FieldHistoryEntry: {
            approvedBy: components["schemas"]["UserRef"] | null;
            changedBy: components["schemas"]["UserRef"];
            /** Format: uuid */
            correctionId: string | null;
            /** Format: date-time */
            deviceTime: string | null;
            entity: string;
            field: string;
            /** @description A field history entry */
            id: string;
            kind: components["schemas"]["HistoryKind"];
            previousValue?: unknown;
            /** Format: date-time */
            recordedAt: string;
            /** Format: uuid */
            recordId: string;
            /** Format: uuid */
            reviewId: string | null;
            value?: unknown;
            version: number;
        };
        FieldHistoryPage: {
            entries: components["schemas"]["FieldHistoryEntry"][];
            /** @description A field history entry */
            nextAfterId: string | null;
        };
        FieldReviewPage: {
            /**
             * Format: uuid
             * @description Pass as afterId for the next page; null on the last
             */
            nextAfterId: string | null;
            reviews: components["schemas"]["FieldReviewView"][];
        };
        FieldReviewView: {
            alternates: {
                by: components["schemas"]["UserRef"];
                /** Format: date-time */
                deviceTime: string | null;
                /** @description A field history entry */
                historyId: string;
                value?: unknown;
            }[];
            current: components["schemas"]["FieldState"];
            /** @description Who recorded the chart’s value; null when nobody did. In the team list and a decision’s answer */
            currentBy?: components["schemas"]["UserRef"] | null;
            field: string;
            /** Format: uuid */
            id: string;
            needs: components["schemas"]["ReviewNeeds"];
            /** Format: date-time */
            openedAt: string;
            patient?: components["schemas"]["PatientSummary"];
            /** Format: uuid */
            patientId: string;
            /** @enum {string} */
            status: "open" | "decided" | "obsolete";
        };
        /** @description On conflict, or when the value was kept but not applied: the value the server holds */
        FieldState: {
            /** Format: date-time */
            changedAt: string | null;
            /** Format: uuid */
            changedBy: string | null;
            value?: unknown;
            version: number;
        };
        FlagChangeMark: {
            /** Format: date-time */
            at: string;
            /** @description Who marked it, by their display name now */
            byName: string;
            /** @description Left out as the change’s own reason is */
            reason?: string;
        };
        /** @enum {string} */
        FlagColor: "red" | "orange" | "yellow" | "green" | "teal" | "blue" | "purple" | "grey";
        FlagDuplicate: {
            /** @description Why, in a few words. Logged. */
            comment: string;
            /** Format: uuid */
            patientA: string;
            /** Format: uuid */
            patientB: string;
        };
        FlagHistoryRow: {
            /** @enum {string} */
            action: "set" | "clear";
            /** @description Who made it, by their display name now */
            authorName: string;
            /** Format: uuid */
            changeId: string;
            /**
             * Format: date-time
             * @description The change’s time, never later than its receipt
             */
            effectiveAt: string;
            enteredInError: components["schemas"]["FlagChangeMark"] | null;
            /** Format: uuid */
            flagId: string;
            /** @description The flag’s name now */
            name: string;
            /** @description Left out of a change entered in error for a reader who neither made it nor is a Program Admin */
            reason?: string;
            tier: components["schemas"]["FlagTier"];
        };
        /** @description Primary before secondary, then by rank, then name, then ID */
        FlagList: components["schemas"]["ListedFlag"][];
        /**
         * @description primary: the risk level, one at a time; secondary: conditions
         * @enum {string}
         */
        FlagTier: "primary" | "secondary";
        Health: {
            demo: boolean;
            /** @enum {string} */
            environment: "local" | "test" | "preview" | "pilot" | "production";
            release: string;
            /** @enum {string} */
            status: "ok";
        };
        /** @enum {string} */
        HistoryKind: "created" | "set" | "filled_blank" | "replaced_after_review" | "kept_both" | "confirmed" | "redirected" | "corrected" | "review_decided" | "merge_fill" | "merge_undone" | "cleared_by_allergy" | "entered_in_error";
        HomeCounts: {
            /** @description Visits in the attestation queue (GET /v1/team/attestation-queue); encounters.chart and a credential that attests */
            attestationWaiting?: number;
            /** @description Visits in the co-sign queue (GET /v1/team/cosign-queue); encounters.chart and a credential that signs */
            cosignWaiting?: number;
            /** @description How many of those are overdue (lifecycle 3.9) */
            notesOverdue?: number;
            /** @description The drafts the caller acts as the author of (GET /v1/me/notes-to-finish); encounters.chart */
            notesToFinish?: number;
            /** @description The stock alerts a phone shows the caller (GET /v1/inventory/alerts?surface=phone), 0 while they are on an outing under way; sent to every member, since that list is open to every member */
            stockAlerts?: number;
            /** @description The team’s drafts (GET /v1/team/incomplete-notes); team.manage_users */
            teamIncomplete?: number;
            /** @description How many of the team’s drafts are overdue, as that list says each is; team.manage_users */
            teamOverdue?: number;
        };
        IdentityCorrection: {
            baseVersion: number;
            /** @enum {string} */
            field: "legalName" | "birth";
            /**
             * @description declined: an amendment request refused with a reason; the chart is unchanged
             * @enum {string}
             */
            outcome: "corrected" | "declined";
            /** @description Why, in a few words. Logged. */
            reason: string;
            /** @description A HIPAA §164.526 amendment request */
            requestedByPatient: boolean;
            value: components["schemas"]["LegalNameInput"] | components["schemas"]["BirthInput"];
        };
        /** @enum {string} */
        IdLinkReason: "first_card" | "lost" | "damaged" | "stolen" | "patient_request" | "other";
        IdLinkState: {
            active: components["schemas"]["IdLinkView"][];
            history: components["schemas"]["IdLinkView"][];
        };
        /** @enum {string} */
        IdLinkStatus: "active" | "retired";
        IdLinkSummary: {
            /** Format: date-time */
            effectiveAt: string;
            /** Format: uuid */
            id: string;
            /**
             * Format: uuid
             * @description The patient record the link was issued on
             */
            issuedOn: string;
            madeOffline: boolean;
            status: components["schemas"]["IdLinkStatus"];
            /** @description patients.edit only */
            url?: string;
        };
        IdLinkView: {
            /** Format: date-time */
            effectiveAt: string;
            /** Format: uuid */
            id: string;
            issuedBy: components["schemas"]["UserRef"];
            /** Format: uuid */
            issuedOn: string;
            madeOffline: boolean;
            reason: components["schemas"]["IdLinkReason"];
            /** Format: uuid */
            replacedBy: string | null;
            /** Format: date-time */
            restoredAt: string | null;
            /** Format: date-time */
            retiredAt: string | null;
            /** @enum {string|null} */
            retiredReason: "regenerated" | "superseded_by_newer" | null;
            status: components["schemas"]["IdLinkStatus"];
            /** @description First 12 hex characters of the token’s SHA-256 */
            tokenRef: string;
            /** @description Active links only, for patients.edit */
            url?: string;
        };
        IncompleteNote: components["schemas"]["NoteToFinish"] & {
            author: components["schemas"]["UserRef"] & unknown;
            /** @description The author is still an active member of the team */
            authorActive: boolean;
            /**
             * @description The patient’s preferred name, from the chart they were merged into when they were, as a queue row shows it; null for a visit with no patient, and without patients.view
             * @default null
             */
            preferredName: string | null;
            /**
             * @description The note type’s title, so no page reads the note types list to word it; empty only in a copy cached before it was sent
             * @default
             */
            title: string;
        };
        IncompleteNotes: {
            notes: components["schemas"]["IncompleteNote"][];
        };
        IndexDuplicateHint: {
            status: components["schemas"]["DuplicateHintStatus"];
        };
        IndexEntry: {
            aliases: {
                alias: string;
                /**
                 * Format: uuid
                 * @description The street name’s record, which a phone may remove offline; null for a merged name
                 */
                id: string | null;
                /**
                 * @description merged_name: the preferred name of a record merged into this one. Not a street name record
                 * @enum {string}
                 */
                kind: "alias" | "merged_name";
            }[];
            allergies: {
                category: components["schemas"]["AllergyCategory"];
                /** Format: uuid */
                id: string;
                severity: components["schemas"]["AllergySeverity"];
                substance: string;
            }[];
            allergyScreen: components["schemas"]["AllergyScreen"];
            birth: components["schemas"]["BirthView"] | null;
            duplicate: components["schemas"]["IndexDuplicateHint"] | null;
            flags?: components["schemas"]["IndexFlags"];
            idLinks: {
                /** Format: date-time */
                effectiveAt: string;
                /** Format: uuid */
                id: string;
            }[];
            /**
             * Format: date
             * @description A calendar date, YYYY-MM-DD
             */
            lastSeenOn: string | null;
            /** Format: uuid */
            patientId: string;
            preferredName: string | null;
            /** @description Fields with an open review */
            reviews: string[];
            usualArea: string | null;
            versions: {
                allergyScreen: number;
                preferredName: number;
                usualArea: number;
                visualDescriptor: number;
            };
            visualDescriptor: string | null;
        };
        /** @description The patient’s current flags by ID, as the reader may see them: a sensitive one only under idx1+sens. Sent with every entry; an entry without it, kept from before, holds none */
        IndexFlags: {
            /**
             * Format: uuid
             * @description The risk level, or none
             */
            primary: string | null;
            /** @description The conditions, by rank, then name, then ID */
            secondary: string[];
        };
        InventoryLocation: {
            /** Format: uuid */
            bagId: string | null;
            /**
             * Format: uuid
             * @description The location’s ID: a bag’s is its preset’s. Null for team stock until its first movement makes it; it holds nothing until then, and a count names it by null
             */
            id: string | null;
            /** @description The items it lists (carries) */
            itemCount: number;
            /** @enum {string} */
            kind: "team_stock" | "bag";
            /** @description The bag’s name now; null for team stock */
            name: string | null;
            /** @description Its open stock alerts the caller is shown on the portal now (design 5.6): none while they are on a run */
            openAlerts: number;
            /** @description Who carries the bag themselves (PRD main 474); null for none, and for team stock */
            owner: components["schemas"]["InventoryUserRef"] | null;
            /** @description The team’s recountDays is set and the last set-up count or correction here is older than it (design 5.2) */
            recountDue: boolean;
            /** @description A set-up count was recorded here */
            setUp: boolean;
            /**
             * @description The bag preset’s; null for team stock
             * @enum {string|null}
             */
            state: "active" | "archived" | null;
        };
        InventoryLocations: {
            /** @description Team stock first, then the bags A–Z */
            locations: components["schemas"]["InventoryLocation"][];
        };
        InventoryUserRef: {
            displayName: string;
            /** Format: uuid */
            userId: string;
        };
        InviteMember: {
            credential?: components["schemas"]["Credential"];
            credentialFields?: components["schemas"]["CredentialFields"];
            displayName: string;
            /** Format: email */
            email: string;
            /** Format: uuid */
            roleId: string;
        };
        IssueIdLink: {
            /**
             * Format: uuid
             * @description Made by the client, so a retry issues nothing twice
             */
            linkId: string;
            reason: components["schemas"]["IdLinkReason"];
            /**
             * Format: uuid
             * @description The newest active link the issuer saw; null for a first card
             */
            replacesLinkId: string | null;
        };
        LegalNameInput: {
            family: string | null;
            given: string | null;
        };
        LegalNameView: {
            family: string | null;
            given: string | null;
        };
        /** @description One of the team’s active flags the caller may see */
        ListedFlag: {
            color: components["schemas"]["FlagColor"];
            /** @description The colour’s plain name, shown before the flag’s own */
            colorName: string;
            /** Format: uuid */
            flagId: string;
            name: string;
            rank: number;
            tier: components["schemas"]["FlagTier"];
        };
        LocationStock: {
            /** @description A–Z by name; the page searches them */
            items: components["schemas"]["StockLine"][];
            location: components["schemas"]["InventoryLocation"];
        };
        MarkFlagChange: {
            /** @description Why: trimmed, 3 to 300 characters. Shown only to the change’s author and Program Admins */
            reason: string;
        };
        MarkFlagChangeResult: {
            /** @description The change’s version after its mark */
            version: number;
        };
        /** @enum {string} */
        MatchBand: "likely" | "possible" | "weak";
        /** @enum {string} */
        MatchReason: "name" | "alias" | "legal_name" | "descriptor" | "typo" | "nickname" | "sounds_like" | "initial" | "dob_exact" | "dob_swapped" | "dob_month_year" | "dob_year_slip" | "dob_year" | "dob_estimate";
        Me: {
            /** @description Where Street Medicine ID cards point: the link is `{idLinkBaseUrl}/c#<token>`. Cached on the phone, so a card made offline carries the same URL the portal shows. */
            idLinkBaseUrl: string;
            isOwner: boolean;
            mfa: {
                required: boolean;
                satisfied: boolean;
            };
            pendingAcknowledgements: components["schemas"]["Acknowledgement"][];
            teams: components["schemas"]["MyTeam"][];
            user: {
                displayName: string;
                email: string;
                /** Format: uuid */
                id: string;
            };
        };
        Member: {
            credential: components["schemas"]["Credential"];
            credentialFields: components["schemas"]["CredentialFields"];
            displayName: string;
            email: string;
            /** Format: date-time */
            invitedAt: string;
            /** Format: uuid */
            membershipId: string;
            /** Format: date-time */
            removedAt: string | null;
            role: components["schemas"]["RoleSummary"];
            /** @enum {string} */
            status: "active" | "removed";
            /** Format: uuid */
            userId: string;
        };
        MembershipChange: {
            /** Format: date-time */
            changedAt: string;
            changedBy: {
                displayName: string;
                /** Format: uuid */
                userId: string;
            };
            /** Format: uuid */
            id: string;
            /** @enum {string} */
            kind: "invited" | "role" | "credential" | "removed" | "restored";
            newValue?: unknown;
            oldValue?: unknown;
            reason: string | null;
        };
        MergePage: {
            merges: components["schemas"]["MergeView"][];
            /**
             * Format: uuid
             * @description Pass as afterId for the next page; null on the last
             */
            nextAfterId: string | null;
        };
        MergeProblems: {
            /** @description Why, in a few words. Logged. */
            comment: string;
            /** Format: uuid */
            intoProblemId: string;
        };
        MergeView: {
            comment: string;
            /** Format: uuid */
            id: string;
            merged: components["schemas"]["PairPatient"];
            /** Format: date-time */
            mergedAt: string;
            mergedBy: components["schemas"]["UserRef"];
            /** Format: uuid */
            pairId: string;
            survivor: components["schemas"]["PairPatient"];
            /** @description For a caller with patients.correct_identity, when nothing was merged on top */
            undoable: boolean;
            undone: {
                /** Format: date-time */
                at: string;
                by: components["schemas"]["UserRef"];
                comment: string;
            } | null;
        };
        MyTeam: {
            credential: components["schemas"]["Credential"];
            permissions: components["schemas"]["Permission"][];
            roleKey: string;
            roleName: string;
            /** Format: uuid */
            teamId: string;
            teamName: string;
            /** @enum {string} */
            teamStatus: "active" | "suspended";
        };
        NewChoiceField: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "choice";
            /** @description Words, with no space before or after: not empty, not only spaces */
            label: string;
            /** @description Choose any number, else one */
            many: boolean;
            /** @description The options’ labels, one at least; their codes are made by the server */
            options: string[];
        };
        NewNumberField: {
            decimals: 0 | 1 | 2;
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "number";
            /** @description Words, with no space before or after: not empty, not only spaces */
            label: string;
            max: number;
            min: number;
            unit?: string;
        };
        NewTextField: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            kind: "text";
            /** @description Words, with no space before or after: not empty, not only spaces */
            label: string;
            /** @enum {string} */
            lines: "one" | "many";
            /** @description 1 to 4000 characters */
            maxLength: number;
        };
        NotCarriedBody: {
            /**
             * Format: uuid
             * @description The act’s ID, made once per form (D115): the same act sent again writes nothing more
             */
            id: string;
            /** @description Why: 3 to 300 characters once trimmed; shown in the supply log, never audited */
            reason: string;
        };
        /** @description Every note of the visit that waits for this act and that the caller may act on, each with the hash of what they read */
        NoteActInput: {
            notes: {
                /** @description The note’s contentHash from the visit read: what the person read (lifecycle 4.5) */
                contentHash: string;
                /** Format: uuid */
                noteId: string;
            }[];
            statementVersion: string;
        };
        NoteActResult: {
            notes: {
                attestation: components["schemas"]["NoteAttestation"];
                /** Format: uuid */
                noteId: string;
                status: components["schemas"]["NoteStatus"];
            }[];
        };
        NoteAssigned: {
            /** Format: uuid */
            assignmentId: string;
            /**
             * Format: uuid
             * @description Who acted as the author until now
             */
            fromUserId: string;
            /** Format: uuid */
            noteId: string;
            /** Format: uuid */
            toUserId: string;
        };
        NoteAssignee: {
            credential: components["schemas"]["Credential"];
            displayName: string;
            /** Format: uuid */
            userId: string;
        };
        /** @description Every active member the assign route would take for this note, by name */
        NoteAssignees: {
            assignees: components["schemas"]["NoteAssignee"][];
        };
        /** @enum {string} */
        NoteAttestation: "not_needed" | "waiting" | "attested";
        /**
         * @description Why a note that waits for a co-signature or an attestation waits for someone other than the reader: they wrote it, act as its author (assigned to them), completed it, made its current signature, or cannot see every answer that counts. Given whenever the act’s first refusal of the reader is about the note, whatever their credential. Absent when the note waits for nothing, the reader may act, the first refusal is about their credential, or their role does not chart
         * @enum {string}
         */
        NoteHeldBecause: "wrote" | "acts_as_author" | "completed" | "signed" | "cannot_see_all";
        /** @enum {string} */
        NoteStatus: "draft" | "completed" | "signed";
        NotesToFinish: {
            notes: components["schemas"]["NoteToFinish"][];
        };
        NoteToFinish: {
            /** Format: uuid */
            encounterId: string;
            /** Format: uuid */
            noteId: string;
            noteTypeKey: string;
            /** @description More than 24 hours since the visit started, or since the server received it when its start was not verified */
            overdue: boolean;
            /** Format: uuid */
            patientId: string | null;
            /** Format: date-time */
            startedAt: string;
        };
        /** @description A section copy_section can name from this note type */
        NoteTypeCopySection: {
            id: string;
            /** @description Every id and code the team made (`t_` and a number) that the section holds, at any depth, in the order it writes them: what the note type it is copied into may never have used (id_taken) */
            made: string[];
            title: string;
        };
        NoteTypeDefinition: {
            /** @description The resolved definition, in the format of @sineobex/forms */
            definition: {
                [key: string]: unknown;
            };
            hash: string;
            /**
             * @description A note type’s key, as migration 0017 allows it
             * @example wound_care
             */
            key: string;
            version: number;
        };
        /** @description One operation of a publish (phase 5 design 5.4), applied in the order sent */
        NoteTypeEditOp: {
            /** @enum {string} */
            op: "rename_type";
            /** @description 1 to 80 characters, with no space before or after */
            title: string;
        } | {
            /** @description Hidden leaves it out of the new version; shown copies it back from the last one that had it */
            hidden: boolean;
            /** @enum {string} */
            op: "set_hidden";
            /** @description A field’s path, the entry part of a repeating section left out, or a section’s id */
            path: string;
        } | {
            /** @description Words, with no space before or after: not empty, not only spaces */
            label: string;
            /** @enum {string} */
            op: "rename_label";
            /** @description A field’s path, the entry part of a repeating section left out, or a section’s id */
            path: string;
        } | {
            /** @description Words, with no space before or after: not empty, not only spaces */
            label: string;
            /** @enum {string} */
            op: "add_option";
            /** @description A field’s path, the entry part of a repeating section left out, or a section’s id */
            path: string;
        } | {
            /** @description An option’s code */
            code: string;
            /** @description Words, with no space before or after: not empty, not only spaces */
            label: string;
            /** @enum {string} */
            op: "rename_option";
            /** @description A field’s path, the entry part of a repeating section left out, or a section’s id */
            path: string;
        } | {
            /** @description An option’s code */
            code: string;
            /** @enum {string} */
            op: "retire_option";
            /** @description A field’s path, the entry part of a repeating section left out, or a section’s id */
            path: string;
        } | {
            /** @description The option it goes just before; null for the end */
            before: string | null;
            /** @description An option’s code */
            code: string;
            /** @enum {string} */
            op: "move_option";
            /** @description A field’s path, the entry part of a repeating section left out, or a section’s id */
            path: string;
        } | ((components["schemas"]["NewTextField"] & {
            /** @enum {string} */
            op: "add_field";
            /** @description A section’s id */
            sectionId: string;
        }) | (components["schemas"]["NewChoiceField"] & {
            /** @enum {string} */
            op: "add_field";
            /** @description A section’s id */
            sectionId: string;
        }) | (components["schemas"]["NewNumberField"] & {
            /** @enum {string} */
            op: "add_field";
            /** @description A section’s id */
            sectionId: string;
        })) | {
            /** @description null puts it first */
            afterSectionId: string | null;
            /** @description The fields it starts with, one at least */
            fields: (components["schemas"]["NewTextField"] | components["schemas"]["NewChoiceField"] | components["schemas"]["NewNumberField"])[];
            /** @enum {string} */
            op: "add_section";
            /** @description Words, with no space before or after: not empty, not only spaces */
            title: string;
        } | {
            /** @description null puts it first */
            afterSectionId: string | null;
            /**
             * @description A note type’s key, as migration 0017 allows it
             * @example wound_care
             */
            fromKey: string;
            /** @enum {string} */
            op: "copy_section";
            /** @description A section’s id */
            sectionId: string;
        };
        NoteTypeEntry: {
            /**
             * @description Added by itself with the first Medical note of an encounter
             * @enum {string|null}
             */
            auto: "medical" | null;
            /** @description SHA-256 of the definition’s canonical JSON */
            hash: string;
            /**
             * @description A note type’s key, as migration 0017 allows it
             * @example wound_care
             */
            key: string;
            /** @description Which encounters offer it */
            kinds: ("medical" | "non_medical")[];
            /** @description The Quick encounter */
            quick: boolean;
            /**
             * @description `sensitive` needs patients.view_sensitive to read
             * @enum {string}
             */
            sensitivity: "none" | "sensitive";
            title: string;
            /** @description The newest version the team holds */
            version: number;
        };
        NoteTypeEvent: {
            /**
             * @description installed and platform_updated are the platform installer’s; every other act is a person’s
             * @enum {string}
             */
            act: "created" | "updated" | "archived" | "restored" | "update_taken" | "installed" | "platform_updated";
            /** Format: date-time */
            at: string;
            /** @description Who acted; null for the platform installer */
            by: components["schemas"]["UserRef"] | null;
            /** @description Why, as the person gave it; null for the platform installer */
            reason: string | null;
            /**
             * @description Whose version it is: the team’s, or the platform’s, installed or taken by a person
             * @enum {string}
             */
            source: "team" | "platform";
            /** @description The version the act made, or stood on: an archive and a restore make none */
            version: number;
        };
        /** @description A part an earlier version had and the current version lacks (design 5.4, 8.1) */
        NoteTypeHiddenPart: {
            /** @description An answer’s code */
            code?: string;
            /**
             * @description A section, a field (at any depth) or an answer of a choice field the current version lacks
             * @enum {string}
             */
            kind: "section" | "field" | "option";
            /** @description A section or a field as that version held it, so what is inside it can be named */
            part?: {
                [key: string]: unknown;
            };
            /** @description A section’s id; a field’s path, the entry part of a repeating section left out; for an answer, its field’s path */
            path: string;
            /** @description set_hidden with hidden false copies it back now, unchanged: the editor offers Show again. A part inside a hidden one comes back with it */
            showAgain: boolean;
            /** @description Its title, label or words in the newest version that had it */
            words: string;
        };
        NoteTypeList: {
            noteTypes: components["schemas"]["NoteTypeEntry"][];
        };
        NoteTypePlatformUpdate: {
            /** @description The fields fixed at creation it changes; with any, it is taken only as a new note type */
            changesFixed: ("kinds" | "group" | "sensitivity" | "quick" | "auto")[];
            /** @description The platform’s definition named as this note type’s next version: what taking it in place writes */
            definition: {
                [key: string]: unknown;
            };
            /** @description Send it back as platformVersion to take this update and no other */
            platformVersion: number;
        };
        /** @description What an edit may not touch: “This part can’t be changed.” */
        NoteTypeProtectedParts: {
            /** @description Field paths, the entry part of a repeating section left out */
            fields: string[];
            /** @description Options of choice fields, by the field’s path and the option’s code */
            options: {
                code: string;
                path: string;
            }[];
            /** @description Section ids */
            sections: string[];
            /** @description Nothing in it can be changed, its title and what an edit would add included: the Red flags note */
            whole: boolean;
        };
        NoteTypeRevision: {
            /** @description The team’s revision this write took */
            revision: number;
        };
        NoteTypeView: {
            /** @description The sections a copy from it reads, in order: the platform’s newest released version of a platform note type, whatever the team’s copy holds, else its current version */
            copySections: components["schemas"]["NoteTypeCopySection"][];
            /** @description The team edited, removed or restored it: a platform version is then only offered */
            customized: boolean;
            /** @description Its current version’s resolved definition */
            definition: {
                [key: string]: unknown;
            };
            /** @description What earlier versions had and the current one lacks, newest first: none for a type never hidden from */
            hidden: components["schemas"]["NoteTypeHiddenPart"][];
            key: string;
            protected: components["schemas"]["NoteTypeProtectedParts"];
            /** @description How many active presets name it, by their kind; it can’t be removed while any do */
            referencedBy: {
                [key: string]: number;
            };
            /**
             * @description An archived note type is offered for no new note; every version still reads
             * @enum {string}
             */
            state: "active" | "archived";
            title: string;
            /** @description The update on offer, for the person to review before taking it; null when none is */
            update: components["schemas"]["NoteTypePlatformUpdate"] | null;
            /** @description The update changes a field fixed at creation, so it is taken only as a new note type */
            updateChangesFixed: boolean;
            /** @description A newer platform version is on offer to take */
            updateOnOffer: boolean;
            /** @description Its current version: a publish, a remove and a take send it back */
            version: number;
        };
        Notice: {
            /** Format: date-time */
            createdAt: string;
            entity: string | null;
            /** Format: uuid */
            id: string;
            kind: string;
            /**
             * Format: uuid
             * @description The note a `signoff_not_applied` or `correction_not_applied` notice is about: its record is the held sign-off or correction, which no sync read gives, so a phone that never held it opens the note by this. Null for every other notice
             */
            noteId: string | null;
            /**
             * Format: uuid
             * @description The patient a `flag_change_not_applied`, `order_not_applied` or `patient_alert_not_applied` notice is about: its record is the flag change, order or patient alert a held create or mark (Entered in error, a void, an end) was for, which the phone let go of when it was held, so a phone opens the chart by this. An order’s patient is its visit’s, an alert’s and a flag change’s their own. A patient the team’s chart does not hold is named as none, though the notice is still sent: an order at a visit with no patient, a patient whose own create was held and rejected or still waits for review, a void or an end of a record the server never had. Null for every other notice
             */
            patientId: string | null;
            /** Format: date-time */
            readAt: string | null;
            /** Format: uuid */
            recordId: string | null;
        };
        Ok: {
            /** @enum {boolean} */
            ok: true;
        };
        OrdersToReview: {
            /**
             * Format: uuid
             * @description Pass as afterId for the next page; null on the last
             */
            nextAfterId: string | null;
            /** @description Newest first by the order’s own time */
            orders: components["schemas"]["OrderToReview"][];
        };
        OrderToReview: {
            author: {
                displayName: string;
                /** Format: uuid */
                userId: string;
            };
            /**
             * Format: uuid
             * @description Its visit, which the list links to
             */
            encounterId: string;
            /** @description What the server flagged when it took the order; empty for an override alone */
            flags: ("allergy_unchecked" | "needs_medical_credential" | "needs_ordering_credential")[];
            /**
             * Format: uuid
             * @description The order
             */
            id: string;
            /** Format: uuid */
            itemId: string;
            /**
             * Format: date-time
             * @description The order’s own time
             */
            orderedAt: string;
            /** @description The allergies its orderer overrode at the allergy stop; null for none. Never the reason */
            overriddenAllergyIds: string[] | null;
            /**
             * Format: uuid
             * @description Its visit’s patient; null for a visit with none
             */
            patientId: string | null;
            /** @description Whether it has been voided; never why */
            voided: boolean;
        };
        Outing: {
            /** @description In the order a phone offers them */
            bags: components["schemas"]["OutingBag"][];
            /**
             * Format: date-time
             * @description When its bags were back; null while it is not ended
             */
            endedAt: string | null;
            /** @description Who ended it; null while it is not ended */
            endedBy: components["schemas"]["InventoryUserRef"] | null;
            /** Format: uuid */
            id: string;
            lead: components["schemas"]["InventoryUserRef"];
            /** @description Who goes out, the lead among them, A–Z */
            members: components["schemas"]["InventoryUserRef"][];
            /** @description For the picker; null for none */
            name: string | null;
            /**
             * @description The day (UTC) its bags go out
             * @example 2026-10-20
             */
            serviceDate: string;
        };
        OutingBag: {
            /**
             * Format: uuid
             * @description The bag preset, whose ID is its location’s
             */
            bagId: string;
            /** @description The bag’s name now */
            name: string;
            /**
             * @description The bag preset’s
             * @enum {string}
             */
            state: "active" | "archived";
        };
        OutingBody: {
            /** @description The bags it takes, in the order a phone offers them; none when its people take supplies from team stock */
            bagIds: string[];
            /**
             * Format: uuid
             * @description The act’s ID, made once per form (D115): the same act sent again writes nothing more
             */
            id: string;
            /**
             * Format: uuid
             * @description The route lead its stock alerts go to: one of its members
             */
            leadUserId: string;
            /** @description Who goes out: one to three, the lead among them, each holding routes.view */
            memberIds: string[];
            /** @description For the picker ("North loop"), up to 80 characters; empty or left out for none */
            name?: string | null;
            /**
             * @description The day (UTC) its bags go out
             * @example 2026-10-20
             */
            serviceDate: string;
        };
        Outings: {
            /** @description As they were made */
            outings: components["schemas"]["Outing"][];
        };
        OwnerTeam: {
            activeMembers: number;
            /** Format: date-time */
            createdAt: string;
            /** Format: uuid */
            id: string;
            name: string;
            programAdmins: {
                displayName: string;
                email: string;
                /** Format: uuid */
                membershipId: string;
            }[];
            /** @enum {string} */
            status: "active" | "suspended";
        };
        PairPatient: {
            /** Format: uuid */
            patientId: string;
            summary: components["schemas"]["PatientSummary"];
        };
        PairSide: {
            chart: components["schemas"]["PatientChart"];
            createdBy: components["schemas"]["UserRef"];
            /** @enum {string} */
            createdHow: "phone_offline" | "phone" | "unknown";
            /**
             * Format: uuid
             * @description Phase 8; always null in phase 3
             */
            photoId: string | null;
            /** @description Dates and kinds only */
            recentEncounters: {
                /** Format: uuid */
                id: string;
                kind: string;
                /** Format: date-time */
                startedAt: string;
            }[];
            /** @description Send back in DecideDuplicate.versions */
            version: number;
        };
        PatientChart: {
            /** @description The group’s patient alerts the reader may see, active and ended, oldest first, as records for the phone’s copy: one marked sensitive only for its author and a reader with the sensitive projection (phase 6 design 5.5). On the chart and the phone’s cache; absent where a chart is shown beside a decision */
            alerts?: components["schemas"]["RecordSnapshot"][];
            aliases: components["schemas"]["RecordSnapshot"][];
            allergies: components["schemas"]["RecordSnapshot"][];
            /** Format: uuid */
            canonicalId: string;
            consents: components["schemas"]["ConsentView"][];
            duplicate: components["schemas"]["DuplicateHint"] | null;
            /** @description The group’s flag changes the reader may see, oldest first, as records for the phone’s copy. Sent with every chart; a chart without it holds none */
            flagChanges?: components["schemas"]["RecordSnapshot"][];
            flags?: components["schemas"]["ChartFlags"];
            /** @description Active links of the group: usually one; one per merged record that had a card until the next new card */
            idLinks: components["schemas"]["IdLinkSummary"][];
            /** @description The group’s lab orders the reader may read, voided ones too, oldest first, as records: each one recorded in the last 7 days, or after now by a phone whose clock ran ahead, so the phone and the portal draw New test result from the same orders (phase 6 design 5.5). Each one sent is logged patient.viewed. On the chart and the phone’s cache; absent where a chart is shown beside a decision */
            labOrders?: components["schemas"]["RecordSnapshot"][];
            mergedFrom: {
                /** Format: date-time */
                mergedAt: string;
                /** Format: uuid */
                mergeId: string;
                /** Format: uuid */
                patientId: string;
            }[];
            patient: components["schemas"]["RecordSnapshot"];
            problemHistory?: components["schemas"]["ProblemStatusEvent"][];
            problemNotes?: components["schemas"]["ProblemNoteView"][];
            problems?: components["schemas"]["RecordSnapshot"][];
            /** @description Which projection made this copy */
            projection: string;
            /** @description The last three visits in full, read offline from the cache: on the phone’s cached chart (POST /v1/patients/charts) only */
            recentVisits?: components["schemas"]["VisitRead"][];
            /**
             * Format: uuid
             * @description The merged ID that was asked for
             */
            redirectedFrom?: string;
            reviews: components["schemas"]["FieldReviewView"][];
            timeline?: components["schemas"]["Timeline"];
        };
        PatientHit: {
            band: components["schemas"]["MatchBand"];
            /**
             * Format: uuid
             * @description The canonical patient
             */
            patientId: string;
            reasons: components["schemas"]["MatchReason"][];
            score: number;
            summary: components["schemas"]["PatientSummary"];
        };
        PatientMatchRequest: {
            aliases?: string[];
            birth?: components["schemas"]["BirthInput"];
            /**
             * Format: uuid
             * @description The patient being edited
             */
            excludePatientId?: string;
            legalName?: components["schemas"]["LegalNameInput"];
            preferredName?: string;
            surface: components["schemas"]["Surface"];
        };
        PatientMatchResult: {
            candidates: components["schemas"]["PatientHit"][];
            /** Format: uuid */
            checkId: string;
        };
        PatientRedirect: {
            /** Format: date-time */
            mergedAt: string;
            /** Format: uuid */
            mergedId: string;
            /** Format: uuid */
            survivorId: string;
        };
        PatientSearch: {
            birth?: components["schemas"]["BirthQuery"];
            /** @description Only patients carrying every flag named among their current flags, either tier. One that is not a flag of the team is refused 422 unknown_flag; then one the role may not see, 403 flag_hidden */
            flagIds?: string[];
            /** @default 20 */
            limit: number;
            /** @description Name, street name or description */
            name?: string;
            surface: components["schemas"]["Surface"];
        };
        PatientSearchResult: {
            hits: components["schemas"]["PatientHit"][];
            /** @description More matched than shown: ask for more letters or a birth year */
            truncated: boolean;
        };
        PatientSummary: {
            ageYears?: number | null;
            aliases?: string[];
            allergy?: components["schemas"]["AllergySummary"];
            birth?: components["schemas"]["BirthView"] | null;
            duplicateHint?: boolean;
            /**
             * Format: date
             * @description A calendar date, YYYY-MM-DD
             */
            lastSeenOn?: string | null;
            legalName?: components["schemas"]["LegalNameView"] | null;
            preferredName?: string | null;
            usualArea?: string | null;
            visualDescriptor?: string | null;
        };
        /** @enum {string} */
        Permission: "team.manage_users" | "team.manage_presets" | "team.view_audit" | "patients.view" | "patients.edit" | "patients.correct_identity" | "patients.review_duplicates" | "patients.view_sensitive" | "patients.view_sensitive_exams" | "patients.reverse_resolved" | "encounters.chart" | "checkins.create" | "referrals.create" | "routes.view" | "routes.manage" | "inventory.view" | "inventory.manage" | "billing.view_codes" | "exports.billing" | "exports.grant" | "exports.data" | "quarantine.review" | "devices.manage";
        PermissionInfo: {
            description: string;
            key: components["schemas"]["Permission"];
        };
        PresetEvent: {
            /**
             * @description installed and platform_updated are the platform installer’s; every other act is a person’s
             * @enum {string}
             */
            act: "created" | "updated" | "archived" | "restored" | "update_taken" | "reordered" | "installed" | "platform_updated";
            /** Format: date-time */
            at: string;
            /** @description That version’s body, in the shape of @sineobex/presets for its kind */
            body: {
                [key: string]: unknown;
            };
            /** @description Who acted; null for the platform installer */
            by: components["schemas"]["UserRef"] | null;
            /** @description Why, as the person gave it; null for the platform installer */
            reason: string | null;
            /**
             * @description Whose version it is: the team’s, or the platform’s, installed or taken by a person
             * @enum {string}
             */
            source: "team" | "platform";
            /** @description The version the act made, or stood on: an archive and a restore make none */
            version: number;
        };
        PresetPlatformUpdate: {
            /** @description The platform’s body, naming the team’s presets: what taking it writes */
            body: {
                [key: string]: unknown;
            };
            /** @description The fields fixed at creation it changes; with any, it is taken only as a new preset */
            changesFixed: string[];
            /** @description Send it back as platformVersion to take this update and no other */
            platformVersion: number;
        };
        PresetRevision: {
            /** @description The team’s revision this write took: a phone’s next pull gets the change */
            revision: number;
        };
        PresetsPull: {
            /**
             * Format: uuid
             * @description Send as epoch next time
             */
            epoch: string;
            /** @description Every preset changed after since, or all of them; archived ones included */
            presets: components["schemas"]["PulledPreset"][];
            /** @description Replace the copy whole: no revision was sent, the revision sent is above the team’s, or another epoch */
            reset: boolean;
            /** @description Send as since next time: the greatest revision among presets, else since */
            revision: number;
        };
        PresetView: {
            /** @description Its current version’s body, in the shape of @sineobex/presets for its kind */
            body: {
                [key: string]: unknown;
            };
            /** @description The team edited, archived or restored it: a platform version is then only offered */
            customized: boolean;
            /** Format: uuid */
            id: string;
            name: string;
            /** @description How many active presets name it, by their kind; only kinds that do. It can’t be archived while any do */
            referencedBy: {
                [key: string]: number;
            };
            /**
             * @description An archived preset is offered for no new work
             * @enum {string}
             */
            state: "active" | "archived";
            /** @description The update on offer, for the person to review before taking it; null when none is */
            update: components["schemas"]["PresetPlatformUpdate"] | null;
            /** @description The update changes a field fixed at creation, so it is taken only as a new preset */
            updateChangesFixed: boolean;
            /** @description A newer platform version is on offer to take */
            updateOnOffer: boolean;
            /** @description Its current version: an edit sends it back */
            version: number;
        };
        ProblemNoteView: {
            author: components["schemas"]["UserRef"];
            /** Format: uuid */
            encounterId: string | null;
            /** Format: uuid */
            id: string;
            /** Format: uuid */
            problemId: string;
            text: string;
            /** Format: date-time */
            writtenAt: string;
        };
        /** @enum {string} */
        ProblemStatus: "new" | "ongoing" | "resolved";
        ProblemStatusEvent: {
            /** Format: date-time */
            at: string;
            by: components["schemas"]["UserRef"];
            /** Format: uuid */
            encounterId: string | null;
            /** @description A field history entry */
            historyId: string;
            kind: components["schemas"]["HistoryKind"];
            /** Format: uuid */
            problemId: string;
            status: components["schemas"]["ProblemStatus"];
        };
        ProblemView: {
            author: components["schemas"]["UserRef"];
            code: string | null;
            codeDisplay: string | null;
            /** Format: date-time */
            createdAt: string;
            enteredInError: {
                /** Format: date-time */
                at: string;
                by: components["schemas"]["UserRef"];
                reason: string;
            } | null;
            /** Format: uuid */
            id: string;
            /** Format: uuid */
            mergedInto: string | null;
            notes: components["schemas"]["ProblemNoteView"][];
            /** Format: uuid */
            patientId: string;
            /** Format: uuid */
            recurrenceOf: string | null;
            /** Format: uuid */
            resolvedInErrorOf: string | null;
            /** @enum {string|null} */
            reversalRequest: "open" | "reversed" | "declined" | null;
            sensitive: boolean;
            status: components["schemas"]["ProblemStatus"];
            statusHistory: components["schemas"]["ProblemStatusEvent"][];
            title: string;
        };
        PublishNoteType: {
            /** @description The version you opened: any other is refused as stale, with the current one */
            baseVersion: number;
            ops: components["schemas"]["NoteTypeEditOp"][];
            /** @description Why, in a few words: 3 to 300 characters. Kept in the history, never in the audit log. */
            reason: string;
        };
        PublishNoteTypeResult: {
            /** @description The other note types the publish gave their next version, by key: an option change carried along mapsTo */
            alsoPublished: string[];
            /** @description The version now live */
            version: number;
        };
        PulledPreset: {
            /** @description Its current version’s body, in the shape of @sineobex/presets for its kind */
            body: {
                [key: string]: unknown;
            };
            /** Format: uuid */
            id: string;
            /**
             * @description A phone skips a kind it does not know
             * @enum {string}
             */
            kind: "order_category" | "item" | "bundle" | "flag" | "field_supply_map" | "condition_supply_map" | "bag" | "settings";
            /** @description The platform preset it came from; null for the team’s own */
            originKey: string | null;
            /**
             * @description An archived preset is kept for its name
             * @enum {string}
             */
            state: "active" | "archived";
            /** @description Its current version */
            version: number;
        };
        QuarantineItem: {
            /** Format: uuid */
            changeId: string;
            /** Format: date-time */
            decidedAt: string | null;
            decidedBy: components["schemas"]["UserRef"] | null;
            decisionReason: string | null;
            /** Format: uuid */
            deviceId: string;
            /** Format: date-time */
            deviceTime: string;
            entity: string;
            field: string | null;
            /**
             * @description The reviewer may not read this change (lifecycle 6.4): field and value are null, and nothing names what it holds. Their accept answers 403 change_hidden; they may reject it
             * @enum {boolean}
             */
            hidden?: true;
            /** Format: uuid */
            id: string;
            op: string;
            /**
             * @description awaiting_review: it belongs to a record whose create is also waiting here, so that is decided first
             * @enum {string}
             */
            reason: "access_removed" | "permission" | "awaiting_review";
            /** Format: date-time */
            receivedAt: string;
            /** Format: uuid */
            recordId: string;
            /** @enum {string} */
            status: "pending" | "accepted" | "rejected";
            user: components["schemas"]["UserRef"];
            value?: unknown;
        };
        QuarantinePage: {
            /** @description Oldest first. A held change of a flag the flag rule hides from the reviewer is left out, as if it were not held (D136) */
            items: components["schemas"]["QuarantineItem"][];
            /**
             * Format: uuid
             * @description Pass as afterId for the next page; null on the last
             */
            nextAfterId: string | null;
            /** @description Everyone with items in this status, and the person filtered to, for a filter: each only for an item listed to the reviewer */
            people: components["schemas"]["UserRef"][];
        };
        QuarantineReceipt: {
            results: {
                /** Format: uuid */
                changeId: string;
                /** @description SHA-256 of the canonical JSON of the value, lowercase hex */
                hash?: string;
                reason?: components["schemas"]["RejectReason"];
                /**
                 * @description quarantined: held for a Program Admin; recorded: an activity log entry, now in the audit chain, or a change the chart already holds as the phone sent it
                 * @enum {string}
                 */
                status: "quarantined" | "recorded" | "rejected";
            }[];
        };
        QueueNote: {
            /** @description Who attested it last, when a correction sent it back; null otherwise */
            attestedBefore: components["schemas"]["UserRef"] | null;
            author: components["schemas"]["UserRef"];
            /** @description False for a note the caller may not co-sign or attest: one with an answer they may not see, or one they wrote or signed */
            canAct: boolean;
            /** Format: date-time */
            completedAt: string | null;
            heldBecause?: components["schemas"]["NoteHeldBecause"] & unknown;
            /** Format: uuid */
            noteId: string;
            noteTypeKey: string;
            /** @description Who signed it before, when a correction sent it back; null otherwise */
            signedBefore: components["schemas"]["UserRef"] | null;
            /**
             * @description The note type’s title, so no page reads the note types list to word it; empty only in a copy cached before it was sent
             * @default
             */
            title: string;
        };
        QueueVisit: {
            /** Format: uuid */
            encounterId: string;
            notes: components["schemas"]["QueueNote"][];
            /** Format: uuid */
            patientId: string | null;
            preferredName: string | null;
            /** Format: date-time */
            startedAt: string;
        };
        ReadCorrection: {
            at: string;
            by: string;
            credential: string;
            old: string | null;
            path: string;
            reason: string;
        };
        ReadEntry: {
            id: string;
            items: components["schemas"]["ReadItem"][];
            title: string;
        };
        ReadItem: {
            corrections: components["schemas"]["ReadCorrection"][];
            labels: string[];
            path: string;
            /** @description Null for an answer a correction took away */
            value: string | null;
        };
        ReadModel: {
            sections: components["schemas"]["ReadSection"][];
        };
        /** @description A section with items, or a repeating one with entries */
        ReadSection: {
            entries?: components["schemas"]["ReadEntry"][];
            id: string;
            items?: components["schemas"]["ReadItem"][];
            title: string;
        };
        /** @description The automatic recap of one section with an answer (lifecycle 8.1) */
        RecapLine: {
            section: string;
            text: string;
        };
        ReceiptBody: {
            /**
             * Format: uuid
             * @description The act’s ID, made once per form (D115): the same act sent again writes nothing more
             */
            id: string;
            lines: {
                /** Format: uuid */
                itemId: string;
                /** @description In the item’s unit */
                quantity: number;
            }[];
        };
        /** @enum {string} */
        RecordEntity: "encounter" | "encounter_note" | "patient" | "patient_alias" | "patient_allergy" | "patient_consent" | "problem" | "problem_note" | "id_link" | "note_signoff" | "note_addendum" | "note_correction" | "referral" | "patient_flag_change" | "encounter_order" | "patient_alert";
        RecordRef: {
            entity: components["schemas"]["RecordEntity"];
            /** Format: uuid */
            id: string;
        };
        RecordSnapshot: {
            /** @description What the server holds of the record beyond its fields; no change sets them. Most are set at creation. Some follow what the server records later: a patient’s lastSeenAt, a problem’s status times, merge and reversal request, and a note’s attestation, actingAuthorId and actingAuthorName (who acts as its author, by their display name now), everSigned (signed once, signed now or not), completedAt and signoffId (lifecycle 4.4), and a visit’s hasFinishedNote (a note of it the reader is shown is finished, so its patient, place and summary are locked, lifecycle 3.1). A problem note’s patientId is its problem’s patient, which nothing else of it names (lifecycle 8.4). A note’s createdAt is when the server made it (an admin’s accept, for a create held for review), the order the visit read gives a visit’s notes in, then by ID: to the microsecond, with all six places, so the text sorts as the time does. A sign-off’s signerName, a correction’s correctorName and an addendum’s authorName are as they were then; a referral’s authorName, who recorded it, is their name now. A problem’s statusCheckDue says whether its status check is due, by the team’s window at the server’s time */
            attributes: {
                [key: string]: unknown;
            };
            /** Format: uuid */
            authorUserId: string;
            /** Format: date-time */
            createdAt: string;
            entity: components["schemas"]["RecordEntity"];
            fields: {
                [key: string]: components["schemas"]["FieldState"];
            };
            /** Format: uuid */
            id: string;
            status: string;
            /** Format: date-time */
            updatedAt: string;
            version: number;
        };
        RegisterDevice: {
            appVersion: string;
            /** Format: uuid */
            deviceId: string;
            /** @enum {string} */
            platform: "ios" | "android" | "other";
            /** @description Ed25519 public key, raw bytes, unpadded base64url */
            publicKey: string;
        };
        /** @enum {string} */
        RejectReason: "validation" | "signing_rule" | "stale_reference" | "permission" | "record_locked" | "hash_mismatch" | "awaiting_review";
        RemoveMember: {
            /** @description Why, in a few words. Logged. */
            reason: string;
        };
        ReorderedFlag: {
            /** @description The version the list showed this flag at: any other refuses the whole order as stale, with the current one */
            baseVersion: number;
            /** Format: uuid */
            id: string;
        };
        ReorderFlags: {
            /** @description Every active flag of the tier, each once, in the order its list shows them, each with the version it was listed at */
            flags: components["schemas"]["ReorderedFlag"][];
            /** @description Why, in a few words: 3 to 300 characters. Kept in the history, never in the audit log. */
            reason: string;
            /**
             * @description The risk level (primary) or the conditions (secondary)
             * @enum {string}
             */
            tier: "primary" | "secondary";
        };
        ReorderFlagsResult: {
            /** @description How many flags moved, each to its next version: 0 when none did, and nothing is written */
            changed: number;
        };
        RestockBody: {
            /** Format: uuid */
            bagId: string;
            /**
             * Format: uuid
             * @description The act’s ID, made once per form (D115): the same act sent again writes nothing more
             */
            id: string;
            lines: {
                /** Format: uuid */
                itemId: string;
                /** @description In the item’s unit */
                quantity: number;
            }[];
            /**
             * @description team_stock: team stock gives what the bag gains. outside: the bag gains it and team stock gives nothing (TM-38)
             * @enum {string}
             */
            source: "team_stock" | "outside";
        };
        RestoreNoteType: {
            /** @description Why, in a few words: 3 to 300 characters. Kept in the history, never in the audit log. */
            reason: string;
        };
        RestorePreset: {
            /** @description Why, in a few words: 3 to 300 characters. Kept in the history, never in the audit log. */
            reason: string;
        };
        ReversalRequestPage: {
            /**
             * Format: uuid
             * @description Pass as afterId for the next page; null on the last
             */
            nextAfterId: string | null;
            requests: {
                original: components["schemas"]["ProblemView"];
                patient: components["schemas"]["PatientSummary"];
                /** Format: uuid */
                patientId: string;
                request: components["schemas"]["ProblemView"];
                /** Format: date-time */
                requestedAt: string;
                requestedBy: components["schemas"]["UserRef"];
            }[];
        };
        ReverseResolved: {
            /** @description Why, in a few words. Logged. */
            reason: string;
            /**
             * Format: uuid
             * @description The "Resolved by mistake" entry this answers
             */
            requestProblemId?: string;
        };
        ReverseResolvedResult: {
            /** @description New or Ongoing entries added since, with the same code or title; the request first */
            mergeCandidates: components["schemas"]["ProblemView"][];
            problem: components["schemas"]["ProblemView"];
        };
        /** @enum {string} */
        ReviewNeeds: "patients.edit" | "patients.correct_identity";
        Role: {
            archived: boolean;
            description: string | null;
            /** Format: uuid */
            id: string;
            isStandard: boolean;
            key: string;
            memberCount: number;
            name: string;
            permissions: components["schemas"]["Permission"][];
        };
        RoleInput: {
            description?: string;
            name: string;
            permissions: components["schemas"]["Permission"][];
        };
        RoleSummary: {
            /** Format: uuid */
            id: string;
            isStandard: boolean;
            key: string;
            name: string;
        };
        ServerTime: {
            epochMs: number;
            /** Format: date-time */
            serverTime: string;
        };
        SetBagOwner: {
            /**
             * Format: uuid
             * @description The change’s ID, made once per form. An owner change stores none, so the same change sent again finds the owner already set and writes nothing
             */
            id: string;
            /**
             * Format: uuid
             * @description A member of the team, or null for none
             */
            ownerUserId: string | null;
        };
        SetPatientFlag: {
            /** @enum {string} */
            action: "set" | "clear";
            /** Format: uuid */
            flagId: string;
            /**
             * Format: uuid
             * @description The change’s ID, made once per form by the page, so a retry gets the first answer
             */
            id: string;
            /** @description Why: trimmed, 1 to 500 characters, else reason_invalid. Kept with the change, never logged */
            reason: string;
        };
        SetPatientFlagResult: {
            /** Format: uuid */
            id: string;
        };
        SignatureQueue: {
            rows: components["schemas"]["QueueVisit"][];
        };
        SignedQuarantine: {
            payload: {
                changes: components["schemas"]["SyncChange"][];
                /** Format: uuid */
                deviceId: string;
                /** @enum {string} */
                purpose: "quarantine";
            };
            /** @description Ed25519 signature of the canonical JSON of `payload`, unpadded base64url */
            signature: string;
        };
        SignedStatus: {
            payload: {
                /** Format: uuid */
                deviceId: string;
                /** @enum {string} */
                purpose: "status";
                /** Format: date-time */
                sentAt: string;
            };
            /** @description Ed25519 signature of the canonical JSON of `payload`, unpadded base64url */
            signature: string;
        };
        SignedWiped: {
            payload: {
                /** Format: uuid */
                deviceId: string;
                /** @enum {string} */
                purpose: "wiped";
                /** Format: date-time */
                wipedAt: string;
            };
            /** @description Ed25519 signature of the canonical JSON of `payload`, unpadded base64url */
            signature: string;
        };
        SignoffView: {
            /** @enum {string} */
            act: "complete" | "sign" | "cosign";
            claimedCredential: components["schemas"]["Credential"] | null;
            clockVerified: boolean;
            /** @description Only to whoever acts as the note’s author, its signer, and a reader who sees every answer of any note */
            contentHash?: string;
            credential: components["schemas"]["Credential"];
            /** @enum {string} */
            effect: "signed" | "completed" | "saved_unsigned" | "none";
            /** Format: uuid */
            id: string;
            needsAttestation: boolean;
            /** Format: date-time */
            signedAt: string;
            signer: components["schemas"]["UserRef"];
            statementVersion: string;
        };
        StockAlert: {
            /** @description On the portal only: where the line stands now */
            balance?: number;
            /** @description The UTC date it opened */
            day: string;
            /** @description Opened by a dispense or void whose order the caller may not read, or by the count_absorbed that followed one: shown by its day only, after that day’s alerts with a minute, by location (team stock first, then bags A–Z), item, kind and ID, so neither its place nor the list tells its time (CO-19) */
            hidden: boolean;
            /** Format: uuid */
            id: string;
            item: {
                /** Format: uuid */
                id: string;
                name: string | null;
                unit: string | null;
            };
            /** @enum {string} */
            kind: "negative" | "below_minimum";
            location: {
                /** Format: uuid */
                bagId: string | null;
                /** Format: uuid */
                id: string;
                /** @enum {string} */
                kind: "team_stock" | "bag";
                /** @description The bag’s name now; null for team stock */
                name: string | null;
            };
            /** @description On the portal only: who was out with the bag when it opened; null for none */
            outing?: {
                /** Format: uuid */
                id: string;
                lead: {
                    displayName: string;
                    /** Format: uuid */
                    userId: string;
                };
                /** @description Who went out, the lead among them, A–Z */
                members: {
                    displayName: string;
                    /** Format: uuid */
                    userId: string;
                }[];
                name: string | null;
                serviceDate: string;
            } | null;
            /**
             * Format: date-time
             * @description When it opened; null on an alert shown by its day only
             */
            since: string | null;
        };
        StockAlerts: {
            /** @description By UTC day, newest first; in a day, its alerts with a minute newest first, then by ID, then those shown by their day only */
            alerts: components["schemas"]["StockAlert"][];
            /** @description Whether the caller is on an outing under way: the same whether or not an alert waits for them, so a page can say why it is empty without telling that one does */
            onRun: boolean;
        };
        StockBalance: {
            /** Format: uuid */
            itemId: string;
            /** Format: uuid */
            locationId: string;
            /** @description The sum of its movements there now; it may be under 0 */
            quantity: number;
        };
        StockBalances: {
            /** @description Each line’s balance now, at every location the act moved it, in the order of its lines (a restock’s bag first) */
            balances: components["schemas"]["StockBalance"][];
        };
        StockLine: {
            /** @description Its open alerts the caller is shown on the portal now (5.6): by UTC day, oldest first; in a day, its alerts with a minute oldest first, then by ID, then those shown by their day only */
            alerts: {
                /** @description The UTC date it opened */
                day: string;
                /** @description Opened by a dispense or void whose order the caller may not read, or by the count_absorbed that followed one: shown by its day only, after that day’s alerts with a minute, by kind and ID, so neither its place nor the line tells its time (CO-19) */
                hidden: boolean;
                /** Format: uuid */
                id: string;
                /** @enum {string} */
                kind: "negative" | "below_minimum";
                /**
                 * Format: date-time
                 * @description When it opened; null on an alert shown by its day only
                 */
                since: string | null;
            }[];
            /** @description The sum of its movements here; it may be under 0 */
            balance: number;
            /** @description The location lists it. One not carried is listed only while its balance is not 0, and is shown as Not carried (4.2) */
            carried: boolean;
            /** Format: uuid */
            itemId: string;
            /** @description The bag’s minimum for it while the team’s minimums are on and the bag carries it; null otherwise, and for team stock */
            minimum: number | null;
            /** @description The item’s name now */
            name: string | null;
            /**
             * @description The item preset’s
             * @enum {string|null}
             */
            state: "active" | "archived" | null;
            unit: string | null;
        };
        SupplyLog: {
            /** @description Whole UTC days, newest first; in a day, its lines newest first, then those shown by their day only */
            lines: components["schemas"]["SupplyLogLine"][];
            /** @description Pass as to for the next page: the next older day with a line; null on the last page */
            nextTo: string | null;
        };
        SupplyLogLine: {
            /**
             * Format: date-time
             * @description When it happened; null on a line shown by its day only
             */
            at: string | null;
            /** @description What a count found */
            counted: number | null;
            /** @description The UTC date it happened */
            day: string;
            /**
             * Format: uuid
             * @description The visit of the order it moved for, when the caller may read that order
             */
            encounterId: string | null;
            /** @description A dispense or void whose order the caller may not read, or the count_absorbed that followed one: shown by its location, item, quantity, reason and day only, after that day’s other lines, by item, so neither its place nor a page tells its time (CO-19) */
            hidden: boolean;
            /**
             * Format: uuid
             * @description The movement’s; null on a line shown by its day only
             */
            id: string | null;
            item: {
                /** Format: uuid */
                id: string;
                name: string | null;
                unit: string | null;
            };
            location: {
                /** Format: uuid */
                bagId: string | null;
                /** Format: uuid */
                id: string;
                /** @enum {string} */
                kind: "team_stock" | "bag";
                /** @description The bag’s name now; null for team stock */
                name: string | null;
            };
            /** @description Why: a correction’s or a removal’s reason */
            note: string | null;
            /**
             * Format: uuid
             * @description That order, under the same rule
             */
            orderId: string | null;
            quantity: number;
            /** @enum {string} */
            reason: "dispense" | "void" | "restock_out" | "restock_in" | "received" | "setup_count" | "recount" | "not_carried" | "count_absorbed";
            /** @description Who recorded it; null on a line shown by its day only */
            user: {
                displayName: string;
                /** Format: uuid */
                userId: string;
            } | null;
        };
        /**
         * @description Where the result is shown. On the phone no result carries a legal name.
         * @enum {string}
         */
        Surface: "portal" | "phone";
        SyncChange: {
            /**
             * @description The field version the user saw
             * @default 0
             */
            baseVersion: number;
            /** Format: uuid */
            changeId: string;
            /** @default false */
            clockVerified: boolean;
            /**
             * Format: uuid
             * @description The conflicted change this one resolves
             */
            conflictOf?: string;
            /**
             * Format: date-time
             * @description Device time corrected by the last measured offset; from 1970 through 9999 (UTC)
             */
            correctedTime?: string;
            /**
             * Format: date-time
             * @description From 1970 through 9999 (UTC)
             */
            deviceTime: string;
            entity: components["schemas"]["ChangeEntity"];
            field?: string;
            /**
             * Format: uuid
             * @description An earlier change from this device to the same field that this one builds on
             */
            follows?: string;
            /** @enum {string} */
            op: "create" | "set" | "append";
            /** Format: uuid */
            recordId: string;
            /** @enum {string} */
            resolution?: "replace" | "keep_server";
            /** @description Per-device sequence */
            seq: number;
            /**
             * Format: uuid
             * @description A rejected change this one fixes
             */
            supersedes?: string;
            /** @description Required; null is a value */
            value?: unknown;
            /** @description SHA-256 of the canonical JSON of the value, lowercase hex */
            valueHash: string;
        };
        SyncPush: {
            changes: components["schemas"]["SyncChange"][];
            clock: {
                /** Format: date-time */
                deviceTime: string;
            };
            /** Format: uuid */
            deviceId: string;
            unsynced: {
                counts: {
                    [key: string]: number;
                };
                /** Format: date-time */
                oldest?: string;
            };
        };
        SyncPushResult: {
            clock: {
                flagged: boolean;
                offsetMs: number;
            };
            device: {
                status: components["schemas"]["DeviceStatus"];
            };
            /** @description In the order processed. Changes without a result were not processed; send them again. */
            results: components["schemas"]["SyncResult"][];
            /** Format: date-time */
            serverTime: string;
        };
        SyncResult: {
            /** Format: uuid */
            changeId: string;
            /** @description What the server did beyond storing the value. A sign-off’s (lifecycle 4.6): effect, status, attestation, hashMatches, and for effect none its reason: already_finished, not_author or empty (an empty draft, which does not count). A patient flag change’s create (phase 5 design 6.1): receivedAt, when the server received it (a held one’s hold time), and once on the chart effectiveAt, the time it is ordered by. A flag change’s create taken onto the chart, and its Entered in error mark taken, also carry indexVersion: the team index’s counter just after the change (the number before the dot of the index’s version), so an index whose counter is below it was worked out without the change. An order’s create (phase 6 design 6.1): flags, the review flags it was stored with (allergy_unchecked, needs_medical_credential, needs_ordering_credential), when it has any; never anything of stock. All as stored, so a retry answers the same */
            details?: {
                [key: string]: unknown;
            };
            /** @description The server’s hash of what it stored; purge only on a match */
            hash?: string;
            message?: string;
            quarantined?: boolean;
            reason?: components["schemas"]["RejectReason"];
            server?: components["schemas"]["FieldState"];
            serverVersion?: number;
            /** @enum {string} */
            status: "accepted" | "rejected" | "conflict";
        };
        TakeNoteTypeUpdate: {
            /** @description Take it as a new note type: this one is removed and kept in the history. The only way to take an update that changes what is fixed at creation */
            asNew: boolean;
            /**
             * @description The state you reviewed the note type in, as the list gave it: another by then (restored or removed meanwhile) is refused as stale
             * @enum {string}
             */
            baseState: "active" | "archived";
            /** @description The version you opened: any other is refused as stale, with the current one */
            baseVersion: number;
            /** @description The platform version you reviewed, as the list’s update gave it: a newer one on offer by then is refused as stale */
            platformVersion: number;
            /** @description Why, in a few words: 3 to 300 characters. Kept in the history, never in the audit log. */
            reason: string;
        };
        TakeNoteTypeUpdateResult: {
            /** @description The note type that now holds the update: this one, or the new one */
            key: string;
            /** @description The team’s revision this write took */
            revision: number;
            /** @description Its version now: 1 for a new note type */
            version: number;
        };
        TakePresetUpdate: {
            /** @description Take it as a new preset: this one is archived and kept in the history. The only way to take an update that changes a field fixed at creation */
            asNew: boolean;
            /**
             * @description The state you reviewed the preset in, as the list gave it: another by then (restored or archived meanwhile) is refused as stale
             * @enum {string}
             */
            baseState: "active" | "archived";
            /** @description The version you opened: any other is refused as stale, with the current one */
            baseVersion: number;
            /** @description The platform version you reviewed, as the list’s update gave it: a newer one on offer by then is refused as stale */
            platformVersion: number;
            /** @description Why, in a few words: 3 to 300 characters. Kept in the history, never in the audit log. */
            reason: string;
        };
        TakePresetUpdateResult: {
            /**
             * Format: uuid
             * @description The preset that now holds the update: this one, or the new one
             */
            id: string;
            /** @description The team’s revision this write took: a phone’s next pull gets the change */
            revision: number;
            /** @description Its version now: 1 for a new preset */
            version: number;
        };
        TeamDevice: {
            appVersion: string;
            clockFlagged: boolean;
            clockOffsetMs: number | null;
            /** Format: uuid */
            id: string;
            /** Format: date-time */
            lastSeenAt: string | null;
            /** Format: date-time */
            lastSyncAt: string | null;
            /** Format: date-time */
            oldestUnsyncedAt: string | null;
            openRejections: number;
            platform: string;
            /** Format: date-time */
            registeredAt: string;
            status: components["schemas"]["DeviceStatus"];
            unsyncedCounts: {
                [key: string]: number;
            };
            /** @description Something on the phone has waited more than 24 hours (module 9: an admin alert at 24 hours) */
            unsyncedStale: boolean;
            user: components["schemas"]["UserRef"];
            /** Format: date-time */
            wipedAt: string | null;
            /** Format: date-time */
            wipeRequestedAt: string | null;
        };
        TeamIndexPage: {
            entries: components["schemas"]["IndexEntry"][];
            /** Format: date-time */
            generatedAt: string;
            /** Format: uuid */
            next: string | null;
            /** @description idx1, or idx1+sens for a reader who sees sensitive flags: another copy, sent whole */
            projection: string;
            /** @description First page only: the team’s complete list */
            redirects: components["schemas"]["PatientRedirect"][];
            /** @enum {string} */
            status: "unchanged" | "page";
            version: string;
        };
        TeamIndexRequest: {
            /**
             * Format: uuid
             * @description The previous page’s next
             */
            after?: string;
            /** @description The version this phone holds */
            have?: string;
            /** @default 500 */
            limit: number;
        };
        TeamStatusChange: {
            /** @description Why, in a few words. Logged. */
            reason: string;
            /** @enum {string} */
            status: "active" | "suspended";
        };
        /** @description On the chart and the phone’s cache; absent where a chart is shown beside a decision */
        Timeline: {
            /** @description Newest first, the first 50 */
            encounters: components["schemas"]["TimelineVisit"][];
            referrals: components["schemas"]["RecordSnapshot"][];
        };
        /**
         * @description The note type’s timeline filter (forms 2.2)
         * @enum {string}
         */
        TimelineGroup: "clinical" | "psych" | "social" | "outreach" | "harm_reduction" | "wound";
        TimelineNote: {
            attestation: components["schemas"]["NoteAttestation"];
            group: components["schemas"]["TimelineGroup"];
            /**
             * @description A Medical note: completed for a co-signer or signed, and attested when it waits (lifecycle 3.1)
             * @default false
             */
            medical: boolean;
            /** Format: uuid */
            noteId: string;
            noteTypeKey: string;
            status: components["schemas"]["NoteStatus"];
            /**
             * @description The note type’s title, so no page reads the note types list to word it; empty only in a copy cached before it was sent
             * @default
             */
            title: string;
        };
        TimelinePage: {
            /** @description Newest first, at most 50 */
            encounters: components["schemas"]["TimelineVisit"][];
        };
        TimelineVisit: {
            /** Format: uuid */
            encounterId: string;
            kind: components["schemas"]["EncounterKind"];
            notes: components["schemas"]["TimelineNote"][];
            /** Format: date-time */
            startedAt: string;
            status: components["schemas"]["NoteStatus"];
        };
        UndoMerge: {
            /** @description Why, in a few words. Logged. */
            comment: string;
        };
        UndoMergeResult: {
            /** @description Reviews on the kept chart that offered the merged record’s values and were decided while merged */
            decidedReviews: {
                /** Format: date-time */
                decidedAt: string;
                decidedBy: components["schemas"]["UserRef"];
                field: string;
                /** @description The kept chart took the merged record’s value. Undo leaves it there: check it and correct it by hand */
                keptMergedValue: boolean;
                /** Format: uuid */
                reviewId: string;
            }[];
            keptFields: string[];
            linksIssuedWhileMerged: {
                /** Format: date-time */
                effectiveAt: string;
                /** Format: uuid */
                issuedOn: string;
                /** Format: uuid */
                linkId: string;
                reason: components["schemas"]["IdLinkReason"];
                tokenRef: string;
            }[];
            merge: components["schemas"]["MergeView"];
            /** @description Edits sent to the merged record while merged, which went to the kept chart: move by hand */
            redirectedEdits: {
                /** Format: date-time */
                at: string;
                by: components["schemas"]["UserRef"];
                field: string;
                /** @description A field history entry */
                historyId: string;
                /**
                 * @description applied: written to the kept chart; kept_both: offered in a review there (taken out by the undo); history_only: kept in its history
                 * @enum {string}
                 */
                outcome: "applied" | "kept_both" | "history_only";
            }[];
            restoredLinks: {
                /** Format: uuid */
                issuedOn: string;
                /** Format: uuid */
                linkId: string;
                tokenRef: string;
            }[];
            revertedFields: string[];
            /** @description Open reviews on the kept chart closed because only the merged record’s values were left to choose */
            reviewsClosed: number;
            /** @description The merged record’s own open reviews, which the merge had closed, open again */
            reviewsReopened: number;
        };
        UserRef: {
            displayName: string;
            /** Format: uuid */
            userId: string;
        };
        VisitNote: {
            actingAuthor: components["schemas"]["UserRef"];
            addenda: components["schemas"]["AddendumView"][];
            attestation: components["schemas"]["NoteAttestation"];
            attestations: components["schemas"]["AttestationView"][];
            author: components["schemas"]["UserRef"];
            /**
             * @description The reader may attest it now: the attestation’s own rule asked as if the hash matched (lifecycle 5.4)
             * @default false
             */
            canAttest: boolean;
            /**
             * @description The reader may co-sign it now: the co-sign’s own rule asked as if the hash matched, as a queue’s canAct is (lifecycle 5.3)
             * @default false
             */
            canCosign: boolean;
            /** Format: date-time */
            completedAt: string | null;
            /** @description The note as it is now (lifecycle 4.5), to send with a co-sign or an attest: only to a reader who acts as its author, sees every answer of any note, or may co-sign or attest and sees every answer of this one */
            contentHash?: string;
            corrections: components["schemas"]["CorrectionView"][];
            group: components["schemas"]["TimelineGroup"];
            heldBecause?: components["schemas"]["NoteHeldBecause"];
            /**
             * @description A Medical note: completed for a co-signer or signed, and attested when it waits (lifecycle 3.1)
             * @default false
             */
            medical: boolean;
            /** Format: uuid */
            noteId: string;
            noteTypeKey: string;
            noteTypeVersion: number;
            read: components["schemas"]["ReadModel"];
            /** @description One line per section with an answer, in the definition’s order, over what the reader may see of the note; nothing from a sensitive exam, for any reader */
            recap: components["schemas"]["RecapLine"][];
            signoffs: components["schemas"]["SignoffView"][];
            status: components["schemas"]["NoteStatus"];
            title: string;
        };
        VisitRead: {
            /** @description The visit’s own, naming no note */
            addenda: components["schemas"]["AddendumView"][];
            clockVerified: boolean;
            /** Format: uuid */
            encounterId: string;
            /**
             * @description The visit’s Red flags note, as the reader may read it, shows Show handoff (EMS was activated): GET /v1/encounters/{encounterId}/ems-handoff would give its file (lifecycle 5.7, 9.11)
             * @default false
             */
            hasHandoff: boolean;
            kind: components["schemas"]["EncounterKind"];
            locationText: string | null;
            /** @description The notes the reader may see; no empty draft */
            notes: components["schemas"]["VisitNote"][];
            /** Format: uuid */
            patientId: string | null;
            /**
             * @description The patient’s preferred name, from the chart they were merged into when they were, as a queue row shows it; null for a visit with no patient
             * @default null
             */
            preferredName: string | null;
            /** @description Referrals, allergies, problems, problem notes and orders made at the visit, whichever chart they are on, as the reader may see them: an order the reader may not read is absent, and a void’s reason is left out where it is not theirs to read (phase 6 design 5.1) */
            records: components["schemas"]["RecordSnapshot"][];
            /**
             * @description The IDs of the records above that are on a chart other than the visit’s now, by the patients’ charts: a record kept under a merged ID of the visit’s own patient is on its chart; every record of a visit with no patient is on another
             * @default []
             */
            recordsOnAnotherChart: string[];
            /** Format: date-time */
            startedAt: string;
            status: components["schemas"]["NoteStatus"];
            /** @description Absent for a Medical visit to a reader of no Medical notes */
            summary?: string | null;
        };
        WipeDevice: {
            /** @description Why, in a few words. Logged. */
            reason: string;
        };
    };
    responses: never;
    parameters: never;
    requestBodies: never;
    headers: never;
    pathItems: never;
}
export type $defs = Record<string, never>;
export interface operations {
    listAdminNoteTypes: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Note types */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["NoteTypeView"][];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    createNoteType: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CreateNoteType"];
            };
        };
        responses: {
            /** @description Added at version 1 */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CreateNoteTypeResult"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Conflicts with the current state */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    publishNoteType: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description A note type’s key, as migration 0017 allows it */
                key: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PublishNoteType"];
            };
        };
        responses: {
            /** @description Its next version is live */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PublishNoteTypeResult"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Conflicts with the current state */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    archiveNoteType: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description A note type’s key, as migration 0017 allows it */
                key: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ArchiveNoteType"];
            };
        };
        responses: {
            /** @description Removed, at the version it is at */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["NoteTypeRevision"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Conflicts with the current state */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    getNoteTypeHistory: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description A note type’s key, as migration 0017 allows it */
                key: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Its history */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["NoteTypeEvent"][];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    restoreNoteType: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description A note type’s key, as migration 0017 allows it */
                key: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["RestoreNoteType"];
            };
        };
        responses: {
            /** @description Restored, at the version it is at */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["NoteTypeRevision"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Conflicts with the current state */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    takeNoteTypeUpdate: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description A note type’s key, as migration 0017 allows it */
                key: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["TakeNoteTypeUpdate"];
            };
        };
        responses: {
            /** @description The note type that holds the update, at its version now */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["TakeNoteTypeUpdateResult"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Conflicts with the current state */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    reorderFlags: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ReorderFlags"];
            };
        };
        responses: {
            /** @description How many flags moved */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ReorderFlagsResult"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Conflicts with the current state */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    listPresets: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description The kind of preset */
                kind: "order_category" | "item" | "bundle" | "flag" | "field_supply_map" | "condition_supply_map" | "bag" | "settings";
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Presets */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PresetView"][];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    createPreset: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description The kind of preset */
                kind: "order_category" | "item" | "bundle" | "flag" | "field_supply_map" | "condition_supply_map" | "bag" | "settings";
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CreatePreset"];
            };
        };
        responses: {
            /** @description Created at version 1 */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CreatePresetResult"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Conflicts with the current state */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    editPreset: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
                /** @description The kind of preset */
                kind: "order_category" | "item" | "bundle" | "flag" | "field_supply_map" | "condition_supply_map" | "bag" | "settings";
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["EditPreset"];
            };
        };
        responses: {
            /** @description Its next version */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["EditPresetResult"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Conflicts with the current state */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    archivePreset: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
                /** @description The kind of preset */
                kind: "order_category" | "item" | "bundle" | "flag" | "field_supply_map" | "condition_supply_map" | "bag" | "settings";
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ArchivePreset"];
            };
        };
        responses: {
            /** @description Archived, at the version it is at */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PresetRevision"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Conflicts with the current state */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    getPresetHistory: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
                /** @description The kind of preset */
                kind: "order_category" | "item" | "bundle" | "flag" | "field_supply_map" | "condition_supply_map" | "bag" | "settings";
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Its history */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PresetEvent"][];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    restorePreset: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
                /** @description The kind of preset */
                kind: "order_category" | "item" | "bundle" | "flag" | "field_supply_map" | "condition_supply_map" | "bag" | "settings";
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["RestorePreset"];
            };
        };
        responses: {
            /** @description Restored, at the version it is at */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PresetRevision"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Conflicts with the current state */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    takePresetUpdate: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
                /** @description The kind of preset */
                kind: "order_category" | "item" | "bundle" | "flag" | "field_supply_map" | "condition_supply_map" | "bag" | "settings";
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["TakePresetUpdate"];
            };
        };
        responses: {
            /** @description The preset that holds the update, at its version now */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["TakePresetUpdateResult"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Conflicts with the current state */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    registerDevice: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["RegisterDevice"];
            };
        };
        responses: {
            /** @description Already registered with this key */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Device"];
                };
            };
            /** @description Registered */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Device"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Conflicts with the current state */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    uploadQuarantine: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                deviceId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SignedQuarantine"];
            };
        };
        responses: {
            /** @description Receipts */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["QuarantineReceipt"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Conflicts with the current state */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    deviceStatus: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                deviceId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SignedStatus"];
            };
        };
        responses: {
            /** @description Status */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["DeviceStatusResult"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    confirmWiped: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                deviceId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SignedWiped"];
            };
        };
        responses: {
            /** @description Recorded */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Ok"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    getEncounter: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                encounterId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The visit */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["VisitRead"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    attestEncounter: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                encounterId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["NoteActInput"];
            };
        };
        responses: {
            /** @description Each note’s state now */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["NoteActResult"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Conflicts with the current state */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    cosignEncounter: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                encounterId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["NoteActInput"];
            };
        };
        responses: {
            /** @description Each note’s state now */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["NoteActResult"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Conflicts with the current state */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    getEmsHandoff: {
        parameters: {
            query?: {
                /** @description The reader’s IANA time zone (for example America/Detroit): the file’s times are printed in it, with its name. Without it, in UTC. */
                timeZone?: string;
            };
            header?: never;
            path: {
                encounterId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The handoff, as a PDF to save or print */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/pdf": string;
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    listNoteTypes: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The list */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["NoteTypeList"];
                };
            };
            /** @description Bad request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    getNoteTypeDefinition: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description A note type’s key, as migration 0017 allows it */
                key: string;
                /** @description A version, 1 or more */
                version: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The definition */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["NoteTypeDefinition"];
                };
            };
            /** @description Bad request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    getHealth: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Healthy */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Health"];
                };
            };
        };
    };
    listStockAlerts: {
        parameters: {
            query: {
                /** @description Where the list is read: each is told by its own rule (design 5.6) */
                surface: "portal" | "phone";
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The alerts */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["StockAlerts"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    recordCount: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CountBody"];
            };
        };
        responses: {
            /** @description The balances it counted */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["StockBalances"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Conflicts with the current state */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    getFieldBundle: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The field bundle */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["FieldBundle"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    listInventoryLocations: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The locations */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["InventoryLocations"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    setBagOwner: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description A location’s ID; a bag’s is its preset’s */
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SetBagOwner"];
            };
        };
        responses: {
            /** @description The location */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["InventoryLocation"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Conflicts with the current state */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    markNotCarried: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description The location */
                id: string;
                itemId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["NotCarriedBody"];
            };
        };
        responses: {
            /** @description The location and its items */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["LocationStock"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Conflicts with the current state */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    getLocationStock: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description A location’s ID; a bag’s is its preset’s */
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The location and its items */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["LocationStock"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    listMovements: {
        parameters: {
            query?: {
                /** @description The first day (UTC) the log reaches back to */
                from?: string;
                /** @description One item’s lines */
                itemId?: string;
                /** @description One location’s lines */
                locationId?: string;
                /** @description One reason’s lines */
                reason?: "dispense" | "void" | "restock_out" | "restock_in" | "received" | "setup_count" | "recount" | "not_carried" | "count_absorbed";
                /** @description The last day (UTC) a page starts from: the previous page’s nextTo */
                to?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description A page of the log */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SupplyLog"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    listOutings: {
        parameters: {
            query: {
                /** @description The day (UTC) whose outings are listed */
                date: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The day’s outings */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Outings"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    createOuting: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["OutingBody"];
            };
        };
        responses: {
            /** @description Made, now or by an earlier send of the same form */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Outing"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Conflicts with the current state */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    endOuting: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description The outing’s ID */
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["EndOutingBody"];
            };
        };
        responses: {
            /** @description The outing, ended */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Outing"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Conflicts with the current state */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    receiveStock: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ReceiptBody"];
            };
        };
        responses: {
            /** @description The balances it moved */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["StockBalances"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Conflicts with the current state */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    restockBag: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["RestockBody"];
            };
        };
        responses: {
            /** @description The balances it moved */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["StockBalances"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Conflicts with the current state */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    getMe: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description You */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Me"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    acceptAcknowledgement: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["Acknowledgement"];
            };
        };
        responses: {
            /** @description Recorded */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Ok"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    getHomeCounts: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The counts */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HomeCounts"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    getNotesToFinish: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The drafts */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["NotesToFinish"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    assignNote: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                noteId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["AssignInput"];
            };
        };
        responses: {
            /** @description The assignment */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["NoteAssigned"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Conflicts with the current state */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    getNoteAssignees: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                noteId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The people the note may be assigned to */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["NoteAssignees"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Conflicts with the current state */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    ownerListTeams: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Teams */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["OwnerTeam"][];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    ownerCreateTeam: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CreateTeam"];
            };
        };
        responses: {
            /** @description Created */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["OwnerTeam"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    ownerRemoveMember: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                membershipId: string;
                teamId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": {
                    /** @description Why, in a few words. Logged. */
                    reason: string;
                };
            };
        };
        responses: {
            /** @description Removed */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Member"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Conflicts with the current state */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    ownerAppointProgramAdmin: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                teamId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["AppointAdmin"];
            };
        };
        responses: {
            /** @description Appointed */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Member"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Conflicts with the current state */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    ownerSetTeamStatus: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                teamId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["TeamStatusChange"];
            };
        };
        responses: {
            /** @description Updated */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["OwnerTeam"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Conflicts with the current state */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    getPatient: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                patientId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The chart */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PatientChart"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    correctIdentity: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                patientId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["IdentityCorrection"];
            };
        };
        responses: {
            /** @description The chart after the correction */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PatientChart"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Conflicts with the current state */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    markFlagChangeInError: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                changeId: string;
                patientId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["MarkFlagChange"];
            };
        };
        responses: {
            /** @description Marked */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MarkFlagChangeResult"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Conflicts with the current state */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    setPatientFlag: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                patientId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SetPatientFlag"];
            };
        };
        responses: {
            /** @description Made, now or by an earlier send of the same form */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SetPatientFlagResult"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Conflicts with the current state */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    getPatientHistory: {
        parameters: {
            query?: {
                /** @description The previous page’s nextAfterId */
                afterId?: string;
                /** @description A field name; every field when absent */
                field?: string;
            };
            header?: never;
            path: {
                patientId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description A page of history */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["FieldHistoryPage"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    getIdLinks: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                patientId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Cards */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["IdLinkState"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    issueIdLink: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                patientId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["IssueIdLink"];
            };
        };
        responses: {
            /** @description Cards after the issue */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["IdLinkState"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Conflicts with the current state */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    getPatientTimeline: {
        parameters: {
            query?: {
                /** @description The last visit already shown */
                before?: string;
            };
            header?: never;
            path: {
                patientId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Earlier visits */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["TimelinePage"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    fetchCharts: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["FetchCharts"];
            };
        };
        responses: {
            /** @description Charts */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ChartBundle"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    downloadTeamIndex: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["TeamIndexRequest"];
            };
        };
        responses: {
            /** @description A page, or unchanged */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["TeamIndexPage"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    matchPatients: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PatientMatchRequest"];
            };
        };
        responses: {
            /** @description Candidates */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PatientMatchResult"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    searchPatients: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PatientSearch"];
            };
        };
        responses: {
            /** @description Results */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PatientSearchResult"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    listPermissions: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Catalog */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PermissionInfo"][];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    pullPresets: {
        parameters: {
            query?: {
                /** @description The epoch the phone’s copy came from */
                epoch?: string;
                /** @description The revision the phone holds; everything when absent */
                since?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Presets */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PresetsPull"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    listFlags: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Flags */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["FlagList"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    mergeProblems: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                problemId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["MergeProblems"];
            };
        };
        responses: {
            /** @description The entry kept */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProblemView"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Conflicts with the current state */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    reverseResolvedProblem: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                problemId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ReverseResolved"];
            };
        };
        responses: {
            /** @description Reversed */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ReverseResolvedResult"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Conflicts with the current state */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    syncPush: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SyncPush"];
            };
        };
        responses: {
            /** @description Receipts */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SyncPushResult"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Conflicts with the current state */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    fetchRecords: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["FetchRecords"];
            };
        };
        responses: {
            /** @description Records */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["FetchRecordsResult"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    getAttestationQueue: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The queue */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SignatureQueue"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    searchAudit: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["AuditSearch"];
            };
        };
        responses: {
            /** @description Entries, newest first */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AuditPage"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    verifyAuditChain: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Result */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ChainCheck"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    getCosignQueue: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The queue */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SignatureQueue"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    listDevices: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Devices */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["TeamDevice"][];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    wipeDevice: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                deviceId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["WipeDevice"];
            };
        };
        responses: {
            /** @description Wipe requested */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Ok"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Conflicts with the current state */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    listDuplicates: {
        parameters: {
            query?: {
                /** @description The previous page’s nextAfterId */
                afterId?: string;
                /** @description open: open and not sure */
                status?: "open" | "not_sure" | "decided";
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description A page of pairs */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["DuplicatePage"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    flagDuplicate: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["FlagDuplicate"];
            };
        };
        responses: {
            /** @description The pair */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["DuplicatePairSummary"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    getDuplicatePair: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                pairId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The pair */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["DuplicatePairDetail"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    decideDuplicate: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                pairId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["DecideDuplicate"];
            };
        };
        responses: {
            /** @description Decided */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["DuplicateDecisionResult"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Conflicts with the current state */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    listFieldReviews: {
        parameters: {
            query?: {
                /** @description The previous page’s nextAfterId */
                afterId?: string;
                status?: "open" | "decided";
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description A page of reviews */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["FieldReviewPage"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    decideFieldReview: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                reviewId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["DecideFieldReview"];
            };
        };
        responses: {
            /** @description Decided */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["FieldReviewView"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Conflicts with the current state */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    getIncompleteNotes: {
        parameters: {
            query?: {
                /** @description Only the drafts this person acts as the author of (the route lead’s view, phase 7) */
                author?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description The drafts */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["IncompleteNotes"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    listMembers: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Members */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Member"][];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    inviteMember: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["InviteMember"];
            };
        };
        responses: {
            /** @description Invited */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Member"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Conflicts with the current state */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    getMember: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                membershipId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Member */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Member"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    changeMemberCredential: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                membershipId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ChangeCredential"];
            };
        };
        responses: {
            /** @description Changed */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Member"] & {
                        /** @enum {string} */
                        direction: "up" | "down" | "same";
                    };
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Conflicts with the current state */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    getMemberHistory: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                membershipId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description History */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MembershipChange"][];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    removeMember: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                membershipId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["RemoveMember"];
            };
        };
        responses: {
            /** @description Removed */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Member"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Conflicts with the current state */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    changeMemberRole: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                membershipId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ChangeRole"];
            };
        };
        responses: {
            /** @description Changed */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Member"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Conflicts with the current state */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    listMerges: {
        parameters: {
            query?: {
                /** @description The previous page’s nextAfterId */
                afterId?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description A page of merges */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MergePage"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    undoMerge: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                mergeId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["UndoMerge"];
            };
        };
        responses: {
            /** @description Undone */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["UndoMergeResult"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Conflicts with the current state */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    listNotices: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Notices */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Notice"][];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    markNoticeRead: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                noticeId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Marked read */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Ok"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    listOrdersToReview: {
        parameters: {
            query?: {
                /** @description The previous page’s nextAfterId */
                afterId?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description A page of orders */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["OrdersToReview"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    listProblemReversals: {
        parameters: {
            query?: {
                /** @description The previous page’s nextAfterId */
                afterId?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description A page of requests */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ReversalRequestPage"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    declineProblemReversal: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                problemId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["DeclineReversal"];
            };
        };
        responses: {
            /** @description Declined */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ProblemView"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Conflicts with the current state */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    listQuarantine: {
        parameters: {
            query?: {
                /** @description The previous page’s nextAfterId */
                afterId?: string;
                status?: "pending" | "accepted" | "rejected";
                /** @description Only this person’s items */
                userId?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description A page of items */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["QuarantinePage"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    decideQuarantine: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                itemId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["DecideQuarantine"];
            };
        };
        responses: {
            /** @description Decided */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Ok"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Conflicts with the current state */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    listRoles: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Roles */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Role"][];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    createRole: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["RoleInput"];
            };
        };
        responses: {
            /** @description Created */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Role"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    updateRole: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                roleId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["RoleInput"];
            };
        };
        responses: {
            /** @description Updated */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Role"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Conflicts with the current state */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Validation failed */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    archiveRole: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                roleId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Archived */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Role"];
                };
            };
            /** @description Not signed in, or the session expired */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not allowed; the refusal is logged */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Not found */
            404: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Conflicts with the current state */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    getServerTime: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Current server time */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ServerTime"];
                };
            };
        };
    };
}
