# StudySpace layout and recovery update for Reading Room

## Update the existing site

1. Download a JSON backup in Settings. Store it privately. Keep all backups out of GitHub.
2. In GitHub open library-management-system, branch main, then ReadingRoom-Render-Password. If you made other code changes since your first deployment, compare those files before replacing them.
3. Use Add file > Upload files. Drag only index.html, server.mjs, records.mjs, csv.mjs and test.mjs from the extracted ZIP into this folder together. Commit all five in one change. Leave Render variables and Supabase tables alone. No SQL is needed.
4. Check Render > Deploys for the new commit. If there is no automatic deployment, choose Manual Deploy > Deploy latest commit. Once Live, reload the website and sign in.
5. Under Settings use Download CSV template, then choose a completed CSV. Previewing changes nothing. Check the number of students, payment total and first eight entries. Confirm import only if correct. Keep the downloaded pre-import JSON file secure. Check the Students and Fees pages after import.

## Student actions

Select Students and use Edit or Delete in the Actions column. Delete releases the seat after confirmation. The student remains in Deleted students with their attendance and payment history. Previously archived students also appear here. To undo a removal, choose Restore. The original seat is assigned if available. Otherwise use Edit to choose another. A restore reactivates the original membership, including its previous fee schedule. No library-wide backup restore is needed.

## Moving from StudySpace

On the original site, choose Settings > Export backup > Export. Keep the JSON as downloaded. Do not click Start fresh. Download a separate backup from the destination before continuing. On the updated site choose Settings > Restore backup > Upload backup. Never upload your file to GitHub. Check the counts, amounts, attendance marks and seat capacity before approving a replacement.

The converter supports StudySpace JSON with students, payments, capacity, attendance and string student IDs. It converts rupees into paise, assigns numeric IDs and uses each current fee from the joining month because the source does not provide rate history. Orphan payments, payments exceeding fees, invalid dates, unsupported schemas or unmatched attendance can block a restore. Do not remove records to bypass validation. Verify using the original system. Only confirmed attendance is carried across. Login details remain separate. There is no automatic connection between the sites.

## Student template

Save as UTF-8 comma-separated CSV. Use one row per new student. Import adds records without editing existing students. An invalid row rejects the whole file. Check duplicate active name and phone pairs, shifts and occupied seats. Morning and Evening may share a seat. Full day reserves both. Set capacity before importing.

| Column | Format |
| --- | --- |
| Name | Required. Up to 70 characters |
| Phone | Optional. Format as text to preserve leading zeros and +91 |
| Seat | Whole number within capacity. Blank means unassigned |
| Shift | Morning, Evening or Full day |
| Monthly Fee | Required. Rupees, e.g. 700 or 700.50. No currency symbol or comma |
| Joining Date | YYYY-MM-DD. Blank means today in India |
| Paid Amount | Optional payment, no more than the monthly fee |
| Fee Month | YYYY-MM within membership. Defaults to current month when paid |
| Payment Date | YYYY-MM-DD. Defaults to today when paid |

Leave the last three fields blank if unpaid. Example row for reference only

    Example Student,,5,Morning,700,2026-01-01,350,2026-01,2026-01-02

## Recover deleted records

1. Before any loss, save Settings > Export CSV to a private encrypted drive. Keep dated copies. A blank template contains no records.
2. After accidental deletion, open Settings > Restore backup. Select an unmodified full CSV from before the deletion or your previous Reading Room JSON export. Do not use the new-student template.
3. Compare the active and archived students, seats, payment count and collection total. All records will return to the backup date, including fees. Later changes will be removed from the active library. To cancel, select Cancel.
4. Choose Save current records. Check that the before-restore JSON download is complete. Enter the current admin password, select Restore backup and confirm. Keep the pre-restore JSON in case you need to undo the recovery.
5. Check students, seats and fees. If you need the prior version, restore the before-restore JSON through the same screen. The admin password is unchanged.

Only trusted Reading Room CSV/JSON backups and compatible StudySpace JSON files up to 2 MiB are supported. CSV limit is 30,000 rows. Empty files and empty backups cannot be used to clear the library. The database tables and admin account must still exist. This feature cannot reconstruct records without a backup. Do not upload student data or backups to GitHub.
