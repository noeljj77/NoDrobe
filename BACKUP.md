# Backing up NoDrobe

NoDrobe keeps your wardrobe in your Supabase account: the database for the
details, and a private storage bucket for the photos. **That alone isn't a
complete backup.** A mistaken delete, a lost account or a problem with the
project is copied everywhere the data lives. Keep your own copy as well.

## What the app does for you

**Settings → Export & backup**

| Export | What's in it | Use it for |
|---|---|---|
| **Backup with photos** (`nodrobe-backup-YYYY-MM-DD.zip`) | `nodrobe.json` (clothes, clothing types you added, outfits, calendar plans, wear history, wishlist, settings) plus `photos/` (every photo and thumbnail, including back photos and the originals of cut-out photos) | The real backup. Restores everything. |
| **Backup without photos** (`.json`) | The same data, no photos | A small, quick copy between full backups. |
| **Spreadsheets** (`nodrobe-spreadsheets-YYYY-MM-DD.zip`) | `clothing.csv`, `outfits.csv`, `wishlist.csv`, `calendar-plans.csv`, `wear-history.csv` | Reading in Numbers, Excel or Google Sheets. Not for restoring. |

On iPhone the share sheet opens: choose **Save to Files** and pick iCloud
Drive or another location. On a computer the file downloads.

Times worn and last worn aren't stored separately: they're rebuilt from the
wear history when a backup is restored.

## A practical routine

1. **Monthly**, and after adding a lot of clothes: make a **backup with photos**.
2. Save it **somewhere other than the phone**: iCloud Drive, Google Drive or a computer. Ideally two of those.
3. **Keep the last three** backups and delete older ones. One bad file can't then cost you everything.
4. Every few months, open a backup's preview (**Restore a backup**, then **Cancel**) to make sure it still reads correctly. The preview changes nothing.

## Restoring

**Settings → Export & backup → Restore a backup**, then choose a `.zip` or `.json`.

- The file is checked first. A damaged file, a file that isn't a NoDrobe backup, or a backup with repeated records is refused, and nothing is written.
- A **preview** shows, for each part (clothes, outfits, plans, wear history, wishlist, settings), how many records are **new**, **already here**, or **different**.
- New records are added. Records already here are left alone.
- If any records have **changed since the backup**, you choose: *Keep what's in NoDrobe now* (the default) or *Use the backup's version*. Only the second replaces anything, and only after you press **Restore and replace**.
- **Add missing photos** (on by default) fills in photos a piece here has lost, or that an earlier restore couldn't upload.
- **Nothing is ever deleted** by a restore.
- **Same account**: records keep their ids, so restoring twice is harmless.
- **Different account** (e.g. moving to a new login): records get new ids derived from the new account, so importing the same backup twice is still recognised and doesn't duplicate anything. Photos are uploaded into the new account. A backup without photos restores without pictures.
- If a restore stops part-way (lost connection), what was added stays. Restoring the same file again adds the rest.

## For the project owner (database level)

The app's export covers one user's wardrobe. For the whole Supabase project:

- **Database**: `supabase db dump --linked -f backup.sql` (schema) and
  `supabase db dump --linked --data-only -f data.sql` (rows), with the CLI linked
  to the hosted project. Supabase's own daily backups depend on the plan; on the
  free plan, don't count on them.
- **Storage**: photos aren't in the database dump. The in-app backup with photos
  is the simplest way to keep them.
- Keep `.env` values (project URL and anon key) in a password manager. They're
  not secrets, but you'll need them to rebuild.

## Format versions

- **Version 2** (current) adds a piece's back photo and the uncut originals of cut-out photos (`back_image_path`, `back_thumbnail_path`, `original_image_path`, `back_original_image_path`). An original's file may also carry the garment's outline after the picture, for touching it up later; image viewers ignore it.
- **Version 1** files still restore: the new fields are simply empty.

## Reminder

After each full backup the app notes the time in the account (setting `backup.last`). Home suggests a new backup when the last one is 30 or more days old, or two weeks after the first piece was added if there has never been one. Tapping the × puts the note off for a week on that device. Problem reports (`problem_reports`) are not included in backups.
