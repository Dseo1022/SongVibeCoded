# Spotify Vinyl Player

A turntable-style Spotify controller. A record spins while your music plays.
You can drag the tonearm to seek, scratch the record, and dig through a crate
of your albums, playlists, and queue. The page and the star-filled sky take
their colors from the album that's playing.

The app doesn't play audio itself. It remote-controls Spotify through Spotify
Connect, so the music plays from whatever device Spotify is open on.

## Requirements

- **Node.js 18 or newer.** Check with `node -v`.
- **Spotify Premium.** Spotify only lets apps control playback for Premium
  accounts.
- **Spotify open somewhere**, such as the desktop app, phone, or web player, so
  there's an active device to control.
- **A Spotify developer app**, for the client ID and secret. See the next
  section.

## 1. Set up a Spotify app

1. Go to the [Spotify Developer Dashboard](https://developer.spotify.com/dashboard)
   and create an app.
2. In the app's settings, add this **Redirect URI** exactly:

   ```
   http://127.0.0.1:5173/callback
   ```

3. Check the **Web API** box, then save.
4. Copy the **Client ID** and **Client secret** from the app's settings page.
5. While the app is in development mode, only accounts listed under
   **User Management** can log in. Add your Spotify account's email there.

## 2. Add your keys

Create a file at `server/.env` with your keys:

```
CLIENT_ID=your-client-id
CLIENT_SECRET=your-client-secret
```

This file is in `.gitignore`. Never commit it.

If you're using your own Spotify app, also put your client ID in
`src/spotify/auth.js`:

```js
const clientId = "your-client-id";
```

## 3. Install

From the `spotify-vinyl-player` folder:

```
npm install
cd server
npm install
cd ..
```

## 4. Run it

### Windows: double-click

Double-click **`Vinyl Player.bat`**. It does three things:

- starts the login server on port 3001
- starts the app on port 5173
- opens `http://127.0.0.1:5173` in your browser once both are ready

A console window titled **Vinyl Player** stays open while the app runs.
**Close that window to stop everything.** Minimizing it is fine.

To launch from the desktop, right-click `Vinyl Player.bat` → **Send to** →
**Desktop (create shortcut)**. On Windows 11, choose **Show more options**
first.

### Any platform: one command

```
node launch.mjs
```

This works the same way as the `.bat` file. Press `Ctrl+C` to stop.

### By hand: two terminals

```
# terminal 1
cd server
node server.js

# terminal 2
npx vite --host 127.0.0.1 --port 5173
```

Then open `http://127.0.0.1:5173`.

Use `127.0.0.1`, not `localhost`. Spotify only accepts the exact redirect
address you registered.

## 5. Use it

Click **Login with Spotify** and approve access. Then start playing something
in Spotify, or pick a record from the crate.

### Keyboard shortcuts

| Key | Action |
| --- | --- |
| `Space` | Play / pause |
| `←` `→` | Previous / next song |
| `↑` `↓` | Volume |
| `S` | Shuffle |
| `R` | Repeat (off → playlist/album → song) |
| `L` | Like / unlike the song |
| `M` | Mute the turntable sound effects |
| `C` | Open the crate |

### In the crate

| Key | Action |
| --- | --- |
| `←` `→`, drag, or scroll | Flip through records |
| `Enter` or click | Play the record, or open a playlist |
| `F` | Turn the sleeve over: tracklist, playlist songs |
| `/` | Search |
| `Backspace` | Back out of an open playlist |
| `Esc` | Close |

## Troubleshooting

- **"This site can't be reached" after logging in:** the servers aren't
  running. The Vinyl Player window was probably closed. Start it again and log
  in from the new tab.
- **"No active device":** open Spotify on your computer or phone and play
  anything once, then try again.
- **"Spotify Premium is needed":** playback control only works on Premium
  accounts.
- **Login fails or says the user isn't registered:** check that the redirect
  URI matches exactly. Also check that your account is listed under User
  Management in the Spotify dashboard.
- **Port already in use:** something else is using port 5173 or 3001. This is
  often a copy of the app that's still running. Close the other Vinyl Player
  window, or end the stray `node` process in Task Manager.
