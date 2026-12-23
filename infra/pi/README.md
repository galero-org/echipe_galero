# Raspberry Pi deployment

The image is built for `linux/arm64` by GitHub Actions and published to GHCR. The
Pi only pulls and runs the image; it does not build the application.

## Initial setup

1. Install 64-bit Raspberry Pi OS, enable NTP, and install Docker Engine with
   the Compose plugin.
2. Clone this repository on the Pi and create a private environment file:

   ```sh
   cp .env.example .env
   chmod 600 .env
   ```

   Set `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and
   `CLOUDFLARE_TUNNEL_TOKEN` in `.env`. Set the three `PUBLIC_*` values as
   GitHub Actions secrets before building the image; the public URL and anon key
   are embedded in the frontend by design, but the service-role key is runtime
   only.
3. If GHCR is private, authenticate Docker on the Pi with a read-only package
   token. Then start the app and Caddy:

   ```sh
   cd infra/pi
   docker compose pull
   docker compose up -d app caddy
   ```

   Caddy listens on `127.0.0.1:8080` only. No router port forwarding is needed.
4. Configure a Cloudflare Tunnel hostname to use the origin
   `http://caddy:80`, then start the optional tunnel container:

   ```sh
   docker compose --profile tunnel up -d cloudflared
   ```

   In Cloudflare, route the public hostname to the named tunnel. The tunnel
   container and Caddy share a private Compose network.

## Automated image deployment

The `pi-deploy` workflow publishes `ghcr.io/galero-org/echipe_galero:<sha>`
and `:latest` after pushes to `master`. Configure the following repository
secrets to build images:

- `PUBLIC_SUPABASE_URL`
- `PUBLIC_SUPABASE_ANON_KEY`
- `PUBLIC_SUPABASE_REDIRECT`

For SSH deployment, also set the repository variable `PI_DEPLOY_ENABLED` to
`true` and configure these secrets:

- `PI_HOST`
- `PI_USER`
- `PI_SSH_PRIVATE_KEY`
- `PI_SSH_KNOWN_HOSTS` (pinned host-key lines)

The Pi must have this repository checked out at `/opt/galero` and be able to
pull from GHCR. The workflow updates the app to the immutable commit image tag.
Alternatively, disable SSH deployment and run `docker compose pull app` and
`docker compose up -d app caddy` on a self-hosted runner or over SSH yourself.
