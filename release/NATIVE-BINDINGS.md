# Native transmission bindings

Frozen release v1, 99 entries. Editorial trigger names are not executed as invented engine events. Native notices/projections remain authoritative; overlapping legacy entries do not create a second delivery.

## Dispositions

| Disposition | Count |
| --- | --- |
| existing_recruitment_only | 2 |
| merge_no_separate_delivery | 8 |
| selected_correspondence | 9 |
| superseded_preserve_history | 6 |
| exclusive_result_media | 4 |
| deferred_preserve | 20 |
| authoritative_core_projection | 46 |
| attach_to_core_notice | 4 |

## Core bindings

| Reference | Native implementation | Recipient contract |
| --- | --- | --- |
| CORE-01 | member.invited / coreTransmissionSync | Invited eligible person |
| CORE-02 | member.enrolled / coreTransmissionSync | Enrolled operative |
| CORE-03 | operation.started / coreTransmissionSync | Asset owner |
| CORE-04 | coreStart | Enrolled operative |
| CORE-05 | coreCreateClaim / coreClaimView.respond | Required witness only |
| CORE-06 | coreClaimView.waiting | Claimant |
| CORE-07 | coreResolveClaim | Claimant |
| CORE-08 | coreAnswerClaim / coreClaimView.status | Claimant and disputed witness, separately scoped |
| CORE-09 | coreAdminCommand.decideClaim / decideSuspicion / overturn | Affected participants, individually scoped |
| CORE-10 | coreSuspect / corePlayerView.requests | Suspected operative |
| CORE-11 | corePlayerView.requests (outgoing) | Challenger |
| CORE-12 | coreAnswerSuspicion.denied | Challenger |
| CORE-13 | coreAnswerSuspicion.caught / decideSuspicion | Challenger |
| CORE-14 | coreApplyCatch | Mission owner |
| CORE-15 | coreAnswerSuspicion.already / requests | Relevant parties |
| CORE-16 | corePlayerView.requests.status / coreProjection.openSuspicions | Relevant parties |
| CORE-17 | corePlaceIncident / corePlayerView.interventions | Target |
| CORE-18 | corePlayerView.interventions (outgoing) | Initiator |
| CORE-19 | coreCloseIncident.blocked (target) | Target |
| CORE-20 | coreCloseIncident.blocked (actor) | Authorised initiator / relevant redirector |
| CORE-21 | coreRespond.DIVERT | Original target / redirector |
| CORE-22 | corePlaceIncident.redirected | New target |
| CORE-23 | coreReplace | Mission owner |
| CORE-24 | coreCloseIncident.replaced | Relevant authorised actor |
| CORE-25 | coreExpire.heldByClaim | Mission owner |
| CORE-26 | coreCloseIncident.superseded / closed / withdrawn | Relevant participants |
| CORE-27 | coreIntel.Exposure clue | Target only |
| CORE-28 | coreAsset.REDEPLOY / coreReplace | Asset owner |
| CORE-29 | coreIntel.RECON clue | Investigator |
| CORE-30 | coreAsset.RECON anonymous notice | Investigated operative |
| CORE-31 | asset.decoy.armed / coreTransmissionSync | Owner |
| CORE-32 | coreAsset.RECON decoy-consumed notice | DECOY owner only |
| CORE-33 | coreIntel.TRACE result | Owner |
| CORE-34 | coreTransmissionSync qualification eligibility | Eligible player |
| CORE-35 | resupply.qualification / coreTransmissionSync | Owner |
| CORE-36 | coreTransmissionSync actual resupply sign-up eligibility | Eligible enrolled operative |
| CORE-37 | coreResupply | Owner |
| CORE-38 | resupply.exchanged / coreTransmissionSync | Owner |
| CORE-39 | coreAdminCommand.pause | All enrolled participants |
| CORE-40 | coreResume | All enrolled participants |
| CORE-41 | coreAdminCommand.extend | All enrolled participants |
| CORE-42 | coreFreeze | All enrolled participants |
| CORE-43 | coreAdminCommand.overturn / coreResume | All enrolled participants |
| CORE-44 | coreFinish verified winners | Participants entitled to results |
| CORE-45 | corePlayerView own slots / coreTransmissionSync | Individual operative |
| CORE-46 | member.withdrawn / coreTransmissionSync | Withdrawing member and affected participants separately |

## Authored release

| Reference | Disposition | Delivery binding / canonical notice |
| --- | --- | --- |
| 001 | existing_recruitment_only | manual_recruitment |
| 002 | existing_recruitment_only | manual_recruitment |
| 003 | merge_no_separate_delivery | CORE-04 |
| 004 | selected_correspondence | working_time_milestone at 20% working time |
| 005 | superseded_preserve_history | 005B |
| 006 | merge_no_separate_delivery | CORE-07 |
| 007 | merge_no_separate_delivery | CORE-14 |
| 008 | superseded_preserve_history | 008B |
| 009 | superseded_preserve_history | 009B |
| 010 | merge_no_separate_delivery | CORE-07 |
| 011 | superseded_preserve_history | 011B |
| 012 | exclusive_result_media | locked_result |
| 013 | merge_no_separate_delivery | CORE-45 |
| 014 | deferred_preserve | Preserved, no active delivery |
| 015 | merge_no_separate_delivery | CORE-41 |
| 016 | exclusive_result_media | locked_result |
| 017 | merge_no_separate_delivery | CORE-39 |
| 018 | merge_no_separate_delivery | CORE-40 |
| 019 | deferred_preserve | Preserved, no active delivery |
| 020 | superseded_preserve_history | 020B |
| 021 | deferred_preserve | Preserved, no active delivery |
| 022 | superseded_preserve_history | 022B |
| 023 | deferred_preserve | Preserved, no active delivery |
| 024 | deferred_preserve | Preserved, no active delivery |
| 025 | deferred_preserve | Preserved, no active delivery |
| 026 | deferred_preserve | Preserved, no active delivery |
| 027 | selected_correspondence | after_locked_result |
| 028 | deferred_preserve | Preserved, no active delivery |
| 029 | deferred_preserve | Preserved, no active delivery |
| A01 | attach_to_core_notice | CORE-02 |
| A02 | selected_correspondence | committed_event |
| A03 | attach_to_core_notice | CORE-34 |
| A04 | attach_to_core_notice | CORE-36 |
| A05 | deferred_preserve | Preserved, no active delivery |
| A06 | attach_to_core_notice | CORE-42 |
| 005B | selected_correspondence | working_time_milestone at 30% working time |
| 020B | selected_correspondence | working_time_milestone at 38% working time |
| 022B | selected_correspondence | working_time_milestone at 42% working time |
| 009B | selected_correspondence | working_time_milestone at 60% working time |
| 008B | selected_correspondence | working_time_milestone at 50% working time |
| 011B | selected_correspondence | working_time_milestone at 80% working time |
| A07 | exclusive_result_media | locked_result |
| A08 | exclusive_result_media | locked_result |
| R01 | deferred_preserve | Preserved, no active delivery |
| R02 | deferred_preserve | Preserved, no active delivery |
| R03 | deferred_preserve | Preserved, no active delivery |
| R04 | deferred_preserve | Preserved, no active delivery |
| R05 | deferred_preserve | Preserved, no active delivery |
| R06 | deferred_preserve | Preserved, no active delivery |
| R07 | deferred_preserve | Preserved, no active delivery |
| R08 | deferred_preserve | Preserved, no active delivery |
| R09 | deferred_preserve | Preserved, no active delivery |
| R10 | deferred_preserve | Preserved, no active delivery |

A01/A03/A04/A06 enrich existing canonical notices; their recordings and full written bodies do not generate parallel alerts. CORE-06/11/15/16/18/25 and related evolving states are projections of the same incident, not another gameplay record. CORE-27/29/33 are recipient-scoped intelligence records. CORE-28 labels the REDEPLOY receipt and CORE-43 labels fair resumption after a provisional freeze reversal. CORE-44 carries the exclusive locked ending. Every private asset request rechecks an entitled delivery record.

Template scheduling uses only implemented operation.started, operation.verification, operation.completed and resupply.closed events. Conditions for authoritative gameplay, resupply qualification, working-time milestones and endings remain in code and cannot be changed through arbitrary editorial strings.
