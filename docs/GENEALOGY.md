# Family records and exchange

## Maintaining the tree

Create an official person record before inviting an account. An administrator designates each documented root ancestor explicitly. A branch has a primary root and can have additional roots assigned on a person’s profile. Descendants inherit the branch through recorded parent links. A person with no recorded parents remains searchable even when their root status is unknown.

Use the profile to record parents, children and spouses. The form checks existing links and ancestry before saving. PostgreSQL checks the relationship again inside the transaction. Creating a new person inline and attaching that person happen together. Unknown parent kind is an explicit option.

The tree initially requests two generations below each root. Choose a visible person and expand to load two further levels. A union connects to a child when both spouses are recorded as that child’s parents. One parent, three or more parents, and co-parents with no recorded union retain their direct links. The outline uses the same permission-filtered records as the canvas.

## CSV and GEDCOM

1. Open **Family members → Import and export records** with an administrator account.
2. Choose a UTF-8 CSV or GEDCOM file, up to 5 MB and 2,000 people per batch. Review the preview and unmapped-field list.
3. Confirm the import. A single database transaction creates people and their supported relationships. A failure rolls back the batch. Matching names with compatible dates are skipped, along with affected links, for individual review. The import never links an ambiguous match automatically.
4. Mark root ancestors after checking the imported evidence.

CSV supports first_name, last_name, name_ml, gender, status, birth_date, death_date, birth_date_precision and death_date_precision. Quoted commas, quoted newlines and escaped quotes are accepted. A four-digit year is recorded with YEAR precision. Use a full ISO date for a known day. Without a life-status declaration an imported person is stored as a historical record.

GEDCOM exchange supports the UTF-8 genealogy subset of 5.5.1 for individual names, recorded sex, family pointers, birth and death, year/month/day precision and approximate years. Export uses _NAME_ML, _STATUS, _PARTNER and _UNION where the archive has information standard fields cannot represent faithfully. A family with two recorded parents does not by itself establish a marriage. Unsupported GEDCOM constructs require manual review, including sources, citations, media objects, event notes, complex date ranges and non-Gregorian dates. The original files should be retained separately. GEDCOM export is for genealogy exchange. A full archive backup also requires the database and private storage objects.

## Duplicate review

Possible matches are suggested in the member editor. Compare both profiles, review displayed facts and select a retained profile explicitly. Merging moves links, member assets, address links, branches, event references and outstanding corrections, then soft-deletes the second person and writes an audit entry. The retained record keeps its biography and other authored fields. Archive administrators can still inspect the second record through the removed-record list or database export. Resolve conflicting privacy settings, dates, relationships, accounts and notification history individually. Foreign-key, cycle or uniqueness conflicts abort the merge atomically.

## Checks

The client unit suite covers union versus direct-parent links, deep traversal, a synthetic 2,000-person graph, precision formatting, Malayalam normalization, CSV parsing and GEDCOM import/export. The genealogy SQL suite exercises imports, duplicate skips, audited merges, branch derivation, filtered search and inline creation. Run it after applying all migrations to a disposable database:

```sh
psql -X -v ON_ERROR_STOP=1 "$DATABASE_URL" -f supabase/tests/genealogy.sql
```
