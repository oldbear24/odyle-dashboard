# Runbook

What an operator of an Odyle server does in the common situations, step by step. Background and every setting are in [Deployment](deployment.md); the server's own pages are the PocketBase dashboard's **Odyle** pages (`/_/#/odyle`), in four groups: **Overview** (Apps & packets, Server status, Usage, Storage & backups, Background jobs and the Audit log of what superusers changed), **Game** (Game rules, Dungeons, Classes & maps, Task list, Card reading), **Armory** (Armory, Armory AI, AI knowledge) and **Server** (Announcement & switches, Apps & adapters, Data retention).

Self-hosting works with these documents, but it is not supported: the project runs one server, and questions go to the [issues](https://github.com/oldbear24/odyle-dashboard/issues).

## Deploy a new version

To publish what is on `main`, run **Actions → Dashboard release → Run workflow** with **publish** ticked; merging alone publishes nothing. Run it without publish first to only build and check. The release publishes the image `ghcr.io/oldbear24/odyle-dashboard` tagged `latest`, its version (for example `0.16.0`) and `sha-<commit>`, and a GitHub release with the server ZIPs ([Releases](deployment.md#releases)).

1. Back up: **Settings → Backups → Backup now** (or let the nightly backup be the one; see [Backups and restore](deployment.md#backups-and-restore)).
2. Read the release notes of every version since the running one (the GitHub releases, or the dashboard's **What's new**): a release that needs anything from operators says so.
3. Pull and restart: `docker compose pull && docker compose up -d`. With a pinned tag (below), change the tag first.
4. Check: **Server status** shows the new version and the image's commit; `docker compose ps` shows the container healthy; `docker compose logs --since 10m odyle` shows no failed migrations or jobs.

Migrations run as the server starts, all pending ones in one transaction: a failing one leaves the database as it was and the server does not start, so step 4 shows it at once.

## Upgrading to 1.0.0

Dashboard 1.0.0 removed what earlier releases kept for old Windows apps and old data. Two things need an operator's eye:

- **Servers older than 0.62.0 update to 0.67.1 first.** 0.61.0 to 0.67.1 moved data from before 0.61.0 and 0.62.0 by themselves after the update: the armory's images kept as files in `pb_data/armory_images` became records at each start, and the armory profiles kept before the top players joined them, 200 a minute. 1.0.0 no longer does either. Its migration `1791763286_upgrade_floor.go` checks the data once, before anything of 1.0.0 changes it, and refuses a database those releases have not finished with: files left in `pb_data/armory_images`, or kept armory profiles while the armory has no top players at all. The server then does not start, and the log (`docker compose logs odyle`) names what is left:

  ```text
  failed to apply migration 1791763286_upgrade_floor.go: Odyle 1.0.0 cannot start on this data yet: 120 armory profiles were kept before 0.62.0 and have not joined the top players. Run Odyle 0.67.1 first and let it finish (it adds 200 a minute; the armory's Top players page lists them once it is done), then update to 1.0.0. Nothing was changed.
  ```

  Nothing was migrated: pin `ghcr.io/oldbear24/odyle-dashboard:0.67.1`, `docker compose up -d`, wait until it is done (the folder `pb_data/armory_images` is gone, and **Armory → Armory scout** and the armory's **Top players** list the kept profiles), then pin 1.0.0 or `latest` again. If `pb_data/armory_images` still holds files after 0.67.1 has run for a few minutes, those are images it cannot keep (not PNG, JPEG or WebP, or over 2 MB) and would try again at every start: they are only copies of PLAYNC's pictures, so delete the folder and start 1.0.0. Images that 0.61.0 or later left under `armory_images/` in an S3 storage are no longer read either; they are copies of PLAYNC's, fetched again when their profile is opened, so the prefix can be deleted from the bucket.
- **Windows apps 0.37.0 and newer.** Apps update by themselves, so every installed app should already be on 0.37.0 (**Server status** lists the apps in contact by version). An app paired before device keys (October 2026) can no longer connect: its reader sessions ended with the update, and it tells its player to pair again with a new connection link from the dashboard. **Apps & packets** shows its `session` requests refused with 401.

Rolling back from 1.0.0 to 0.67.1 needs its two migrations undone first (`migrate down 2`, see [Roll back](#roll-back)): rooms get their own `cost` back at the server's Odyle per cube, and the ended sessions stay ended.

## Pin a version

Run a known version instead of `latest`, so a new release does not reach the server before you deploy it:

```yaml
services:
  odyle:
    image: ghcr.io/oldbear24/odyle-dashboard:0.16.0
```

## Roll back

Prefer rolling forward: a fixed version is a merge and a release away. When the running version has to go:

1. **Without new migrations** in the bad version (its release notes and pull request name them; they are the files `backend/migrations/<number>_*.go` it added): pin the previous tag and `docker compose up -d`.
2. **With new migrations**, undo them with the bad version first, which knows them, then pin the previous tag:

   ```sh
   docker compose stop odyle
   # One migration back per count; repeat or raise the count for each migration the bad version added.
   docker compose run --rm --entrypoint /pb/odyle odyle migrate down 1 --dir=/pb/pb_data
   ```

   Then set the previous tag in `compose.yaml` and `docker compose up -d`. A migration's down step drops what it added: the fields and collections of that version and their data.
3. **When the data is damaged**, restore the backup made before the upgrade instead ([Restore](deployment.md#restore-in-the-superuser-dashboard)); changes made since are lost.

## Hold back or roll back a Windows release

A release of odyle-windows is published by hand (its **Windows release** workflow with **publish** ticked); installed apps update to it within a day (at their next start, or at once when the backend hears of it).

1. **Hold a bad release back**: **Apps & adapters → Windows app updates → Hold back versions**, add its version (for example `0.18.0`) and save. Apps from 0.18.0 that have not installed it yet never will, and drop a copy they downloaded already.
2. **Roll back** the apps that installed it: also mark its GitHub release as a **pre-release** (Releases → the version → Edit → *Set as a pre-release*), so the previous release is `latest` again. Apps running the held-back version then install the latest one within a minute, although it is older; the dashboard's download card offers it too.
3. Fix forward with a new version; once it is out, the held-back version can stay on the list (it never comes back) or be removed.

Apps from before 0.18.0, and apps that are not paired, only follow GitHub: marking the release a pre-release stops new installs of it there, but cannot move such apps back.

## A game patch broke reading

After the game's Wednesday maintenance the decoder may stop matching the game's packets.

1. **Server status → Readers** warns when apps connected to the game read no Odyle they could save for 10 minutes; **Apps & packets** shows what the apps send.
2. If wrong values are being saved, switch the adapter off: **Apps & adapters → Packet adapters → Built-in adapters** (its readings are refused from then on), or turn on **Pause packet readers** under **Announcement & switches**: the apps stop reading and say so, and resume by themselves when you switch it off.
3. Tell players: **Announcement & switches → Announcement** (one line, *info* or *warning*): dashboards show it at once and the Windows app on its next contact.
4. Once a fixed Windows release is out, players' apps update themselves; switch readers back on and clear the announcement.

## Pause a feature

**Announcement & switches → Switches** pauses each outbound feature without a deploy: **Pause portrait refresh** (PLAYNC portrait, class and level lookups), **Pause Discord reminders**, **Pause new pairings** (paired apps keep working) and **Pause packet readers**. **Pause the armory** (new PLAYNC profile reads and the armory scout; kept profiles still show) is on the **Armory** page and **Pause the armory AI** on **Armory AI**. Each job's last result is on **Background jobs**. The **Armory** page also sets how many armory lookups run at once: readers' (3 by default) and the scout's (1); fewer ask PLAYNC less at once, and the page lists the queue.

## Post an announcement

**Announcement & switches → Announcement**: up to 300 characters of plain text, *info* or *warning*. Players can hide it until a new one is posted. Empty text removes it. For planned maintenance, set **Show from** and **Show until** (your local time) when you post it: it appears and goes by itself within a minute of those times, and the page says whether it shows now, is scheduled or has ended.

## Restore a backup

See [Backups and restore](deployment.md#backups-and-restore): restore in the superuser dashboard, or by hand from a downloaded backup, and test a restore on a copy before relying on it.

## While the maintainer is away

- The server keeps running the version it has. With `latest` and no automatic pulls nothing changes until someone deploys; pin a version (above) to be sure.
- Players' Windows apps keep their pairing and update only from published releases.
- Another superuser can do everything in this runbook: post announcements, pause readers or features, switch adapters off, and back up or restore. Give that access deliberately: a superuser sees every account. **Audit log** shows who changed which setting or control, ran a job by hand, asked the apps to update or vacuumed the database, and when, for a year.

### Who holds the keys

As of 17 October 2026 the maintainer (oldbear24) is the only one with access; there is no second key-holder yet (owner's decision, #41). A successor or second key-holder needs:

- Admin on the two GitHub repositories (oldbear24/odyle-dashboard and oldbear24/odyle-windows). `main` is protected: changes go through a pull request with green checks, so an admin has to switch the protection off under Settings → Branches for an emergency push.
- The server: shell access to the host running the container, and the PocketBase superuser login.
- The Discord application that signs players in, and the backup location.
- Private vulnerability reports arrive on GitHub (Security → Advisories); SECURITY.md points reporters there.
