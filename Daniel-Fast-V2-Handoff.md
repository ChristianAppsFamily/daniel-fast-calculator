# Daniel Fast Calculator · V2 implementation handoff

**Target:** Existing iPhone app, App Store ID 6762534882. Use Daniel-Fast-V2.html as the interaction and visual reference. Open it directly in a browser. It seeds one running session and three history records on first use. Browser storage retains changes when supported. Keep all sample data out of the shipping app.

## Screen contract

| Screen | Primary job | Interaction |
|---|---|---|
| Today | Manage the open session | Scheduled shows time to start. Active shows remaining time and End & Save. Goal reached shows zero until saved. Fast details opens edit and deletion. |
| Calculator | Preview a schedule at any time | Category, local start and duration drive the end estimate. Start fast or Schedule fast commits. Editing updates the existing session. A second draft cannot replace an open session. |
| Calendar | Find a session by local day | Mark all days overlapped by the interval, including overnight and month boundaries. Show both full date-times below the month. Tapping details uses the same actions as Today. |
| History | Review and reuse saved sessions | Display actual duration. Repeat copies categories and planned duration into an editable Calculator draft starting today. |
| Guided check-in | Record a daily reflection | A 21-calendar-day plan runs independently of timed fasts. Save a local note per plan and day. Prototype contains one sample reading. Supply reviewed readings and a completion screen before releasing a full plan. |

## Visual specification

Use the near-white #FAFBF8 canvas, #17272C timer panel, #CAFF71 primary action, #3867CB chart emphasis and #AC3236 destructive text. Use system sans serif, tabular timer digits and compact monospaced metadata. Cards have 18-point corner radii and approximately 20-point content insets. The tracking strip shows elapsed percentage. The seven-day chart totals saved hours by local end date. Use the four labeled tabs at every phone size. Replace preview glyphs with native icons, support Dynamic Type, and provide VoiceOver summaries for the timer and chart. Keep red destructive actions inside details.

## Implementation sequence

1. Identify the existing session store, notification scheduler, navigation, theme and StoreKit integration. Make a copy of a V1 store for migration tests. Preserve stable IDs, historical status, all selected categories, settings and ad-removal entitlement.
2. Maintain one source of truth shared by the four screens. Store session ID, category list, absolute start, planned end, optional actual end, saved status and reminder preference. Derive scheduled, running and goal-reached states from timestamps on every foreground transition. Use elapsed seconds for timed fasts and local calendar dates for the guided plan.
3. Separate calculation from commitment. Preview changes have no side effects. Save edits on the same session ID. Validate positive duration and valid local dates. Preserve V1 multi-select and minute precision, including 36h and 48h shortcuts. The HTML simplifies these controls to one category and quarter-hour input.
4. Implement End & Save as one idempotent update with actual end time. Cancel its notification. Implement Delete Fast as a destructive confirmation with Keep Fast focused by default. Confirmation removes the session and cancels pending and delivered reminders by stable ID. Refresh all tabs and reconcile orphaned reminders on launch. Neither repeated taps nor retries should create history entries or revive deleted sessions.
5. Retain access to V1 Settings, sharing, time format, appearance, reminder controls and purchase restoration through a secondary entry point. Design notes is preview-only. Reconcile the shipping privacy copy with the configured ad SDK. Keep journal contents local and out of analytics.
6. Build and test in the existing app project. Use the existing bundle identifier and purchase identifiers. Verify an upgrade over V1 on a device before preparing a TestFlight build.

## Acceptance tests

| Test | Expected result |
|---|---|
| Today → Fast details → Delete Fast → Keep Fast | Same session, same reminder and running timer. |
| Confirm Delete Fast, switch tabs, relaunch | Session absent from Today, Calendar and History. Other records and reflections survive. No alert fires at the old end. |
| End & Save early, tap twice, then Repeat | One saved record with actual elapsed time. Repeat opens an unsaved draft using the original goal. |
| Calculate while a fast is open | New estimate is available. Current session and reminder stay intact until explicitly edited or removed. |
| Schedule one minute ahead, then background and reopen | Countdown targets the start first, then the end. Remaining active duration never exceeds the selected duration. |
| Start Nov 29 at 7:30 PM for 16 hours | Calendar marks both days and shows Nov 30 at 11:30 AM as the end in a zone without a clock change that night. |
| Change time zone or cross daylight-saving time | End instant stays start plus chosen duration. Local labels refresh. |
| Edit pending reminder, deny permission, delete offline | Exactly one current reminder when authorized. Status reflects denied permission. Deletion persists locally. |
| Install over V1 with multiple categories, old history and purchased ad removal | Existing records remain readable, categories survive editing, settings and entitlement persist. |
| Test large text, dark appearance, VoiceOver and narrow screens | All four tabs, time controls, confirmation and actions remain reachable and distinguishable. |

**Delivery boundary:** HTML demonstrates interactions in a browser. Native notifications, StoreKit, data migration, a complete devotional library, and iPhone build verification require the production project. Weekly recurrence is a later feature.
