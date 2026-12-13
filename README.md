# Stage Stories

The website for Stage Stories: Juhi, emcee and event host. Plain HTML, CSS and
JavaScript with no build step, made to be hosted free on GitHub Pages.

## How it is put together

| Path | What it is |
| --- | --- |
| `index.html`, `about.html`, `what-i-bring.html`, `services.html`, `events.html`, `testimonials.html`, `contact.html` | Page shells: the menu and an empty `<main>`. Written by `tools/make-pages.pl`, so edit the template there, not the files. |
| `content/site.json` | **Every word, price, event, testimonial and booked date on the site.** |
| `media/` | Photos and clips. `media/samples/` are the placeholders; `media/uploads/` is where the update page puts real photos; `media/video/` holds video clips kept with the site. |
| `assets/` | The design (`css/site.css`), the page code (`js/site.js`) and icons. |
| `admin/` | The update page Juhi uses to change the site herself. |
| `tools/` | A small preview server and the page generator. Not needed by the live site. |

Pages have clean addresses (`/services`, `/contact`); GitHub Pages serves
`services.html` for `/services`, and so does the preview server. `book.html`
only forwards to `/contact`, the page's name before it became "Contact me".

## Previewing on this computer

```
perl tools/serve.pl 8160 .
```

then open <http://127.0.0.1:8160/>. The site needs to be served like this
because it reads `content/site.json`; opening the files directly will not work.

## The update page

Open `/admin/`. It has big buttons for the everyday jobs (read booking
requests, add an event, add photos, add a video, add a testimonial, mark dates
or hours as booked) and forms for everything else: services and prices, the
words and photos on each page, the FAQ, contact details.

- **On the preview server** it runs in test mode and writes straight to the
  files in this folder. Nothing is published. Use it freely.
- **On the live site** it saves to the site's GitHub repository, one commit per
  save, and the site republishes itself about a minute later. It needs an
  access key the first time it is opened on a device (see below).

Photos are shrunk in the browser before upload (a large copy and a small copy),
so phone photos can be added as they are. Videos are added as YouTube or
Instagram links rather than uploaded. A clip can also be kept with the site:
put the file in `media/video/` and use its path (`media/video/name.mp4`) as
the video link, with a cover picture. That part is done by hand, not from the
update page. A testimonial can carry a video in the same way.

A photo can carry `"focus": "80% 40%"` in `content/site.json` to say which
part stays in view where a frame crops it.

Anything still marked `"sample": true` in `content/site.json` shows a small
"Sample" tag on the site. The update page lists what is left to replace under
"Customise your site", with one button to remove all sample events,
photos and testimonials.

## Where it is published

The site is hosted on GitHub Pages from the `gh-pages` branch of this
repository, at <https://jinaynandu.github.io/stage-stories/>. Whatever is on
that branch is live about a minute after it is pushed or saved.

If the repository is ever set up again: push this folder to a `gh-pages`
branch, check Settings > Pages shows *Deploy from a branch* > `gh-pages` >
`/ (root)`, and keep the branch name in `admin/config.js` the same.

### Draft mode

While the site still has sample content it asks search engines not to list
it. Anyone with the link can open it; it just will not turn up on Google. The
switch is on the update page: *Contact details & settings > Show my site on
Google*. It is the last item on the "Customise your site" list.

### Setting up the update page on the live site

1. Make Juhi's access key: GitHub > Settings > Developer settings > Personal
   access tokens > **Fine-grained tokens** > Generate new token.
   Repository access: *Only select repositories* > this one.
   Permissions: *Contents* > **Read and write**. Nothing else.
2. Open `/admin/` on the live site and paste the key. Under *Password &
   devices > Use another device* there is a sign-in link to send to her phone.
   The key can change this one site and nothing else; if a phone is lost,
   delete the token on GitHub and make a new one.

### The password

Once a device has been signed in, the update page asks for a password each
time it is opened there, and again after 15 minutes away.

- Every device starts with the starter password in `admin/config.js`
  (`password`). Juhi chooses her own under *Password & devices*; that is kept
  on that device only, so a second device has its own.
- The password is a second lock on top of the sign-in link, not a replacement
  for it. The keys are stored on the device scrambled with the password, and a
  device that was never signed in has nothing for a password to open. That is
  deliberate: the page is public, so a short password on its own would let in
  anyone who guessed it.
- Forgotten password: open the sign-in link again. It lets her in and puts
  that device back on the starter password.
- *Lock now* closes the page until the password is typed; *Sign out of this
  device* removes the keys from it altogether.

### When the site gets its own domain

- Add the domain under Settings > Pages.
- In `tools/make-pages.pl` set `$SITE_URL` to the new address (with the
  trailing slash) and run `perl tools/make-pages.pl`. That updates the
  canonical links and the preview image used when the link is shared.
- `admin/config.js` already names the repository, which is what the update page
  uses once the address no longer ends in `github.io`.

## How booking requests reach Juhi

The Contact me page shows her calendar and a form that asks for the visitor's
WhatsApp number, email and event details. Sending it does not open WhatsApp,
email or Instagram on the visitor's side. The request is posted to Juhi's
**enquiry inbox**, and she replies on WhatsApp herself.

- **The inbox** is a small program in her own Google account (its code is
  `admin/inbox.gs.txt`). Requests are kept there and not in this repository,
  because these files are public and a request holds someone's name, number
  and email. It also emails her when a new one arrives; where those alerts go,
  and a button to send a test, are under *Enquiries > Inbox settings*.
- **Enquiries**, on the update page, lists them as New, Booked and Closed.
  Each has a WhatsApp button that opens a chat with that person.
- **Confirm booking** blocks the public calendar: the whole day, or only the
  hours she chooses, so someone else can still ask for a different time that
  day. Cancelling a booking frees the time again.
- **Setting it up** is a one-time job with on-screen steps: update page >
  Enquiries > Set up the inbox. Until then the form says requests are being
  switched on, and cannot send.
- The inbox's address is in `content/site.json` (`enquiries.endpoint`). The
  key that opens it stays on each device and travels in the sign-in link, so
  after setting up, send Juhi a fresh link (*Password & devices > Use another
  device*).
- If `admin/inbox.gs.txt` changes, copy the code again from the set-up screen,
  paste it over the old code in the Google project, and publish it with
  Deploy > Manage deployments > edit > New version, so the address stays the
  same.

In `content/site.json`, `availability.booked` lists the days that are fully
booked and `availability.partial` lists the hours taken on days that still
have room. Both are also editable under *My calendar*.

## Changing the design or the page code

After editing `assets/css/site.css` or `assets/js/site.js`, raise `$VERSION` in
`tools/make-pages.pl` and run it, so returning visitors get the new files.

## Photo credits

The placeholder photos in `media/samples/` are all public-domain (CC0) images
found through Openverse. Their sources and photographers are recorded in
`media/samples/index.json`. They are stand-ins and should be replaced with
Juhi's own photos.
