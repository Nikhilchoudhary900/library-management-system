# Reading Room • Render deployment

This version runs on one Node 24 web service. It uses Supabase PostgreSQL through its Data API. The existing private site stays separate. The Render address will have a public login page with one shared administrator password. No ChatGPT account is required there.

## Upgrade an existing Render installation

Run password.sql once in the same Supabase SQL Editor before deploying the updated code. Existing records are preserved. Replace the repository files and redeploy. New installations only need setup.sql.

## 1. Prepare the database

Create a dedicated project at https://supabase.com/dashboard. Choose the free plan if available. In SQL Editor run setup.sql once. Leave the Data API enabled for the public schema. The script enables row-level security and gives the app's server role access. Do not add anonymous policies.

Copy the project URL and the server secret key from the project's API settings. Use the sb_secret_ key, or the legacy service_role key. Never use a publishable key for the server. Keep these credentials out of Git, chat, screenshots and frontend code.

## 2. Deploy

1. Create a private GitHub repository. Upload the extracted files at its root. Keep render.yaml beside server.mjs. Never upload student backups or secrets.
2. In https://dashboard.render.com choose New > Blueprint and connect the repository. Select render.yaml and review the free web service plan. Change the service name in the YAML if needed.
3. Set the three secret fields when prompted.

| Name | Value |
| --- | --- |
| SUPABASE_URL | Project URL such as https://yourproject.supabase.co without a final slash |
| SUPABASE_SECRET_KEY | Server secret from the dedicated Supabase project |
| ADMIN_PASSWORD | New unique password of 16 to 200 characters stored in your password manager |

4. Deploy and open the HTTPS URL. If startup fails, verify the project URL, API key and SQL setup. The server checks the database before it starts. To change the password, open Settings > Change password, enter the current password and confirm a new password of 16–200 characters. All sessions are revoked. Save the password securely. ADMIN_PASSWORD is used only until the first change. Keep the environment variable configured. Changing it later cannot override the Supabase password hash. There is no email reset.
5. Before creating any records, import existing data if needed. Otherwise test with a fictional student, verify from another device and download a backup in Settings. Sign out. There is no timed logout. Sign out manually before leaving a shared device. Refreshing or closing the tab or restarting the service requires a fresh sign-in. Free hosting can sleep and require a fresh sign-in.

## 3. Optional transfer from the private site

Only use a trusted Reading Room JSON export. This is not an SQLite importer. Stop editing the old site, download its latest backup under Settings and keep the original. Use Node 24 on your own computer. In the extracted directory run

    node import.mjs /absolute/path/backup.json --check

For import, create a private file outside the repo called reading.env containing SUPABASE_URL and SUPABASE_SECRET_KEY on separate lines in NAME=value format. Then run

    node --env-file=/absolute/path/reading.env import.mjs /absolute/path/backup.json

Import requires an empty database initialized by setup.sql. Remove the temporary credentials file securely. Check students, seats and fees before switching users over. Future changes will not synchronize between the two versions.

## 4. Backups and limits

Download the JSON backup at the end of every working day. Keep independent dated copies on an encrypted drive and test importing one into a fresh project periodically. The app stores a full snapshot per change and attempts to retain 101 versions. Monitor Supabase storage. This design is for small libraries. Provider limits and availability can change. No hosted plan replaces an independent backup.

Run node test.mjs for a local API test with simulated storage. It uses no real credentials or records.
