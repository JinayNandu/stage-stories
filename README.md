# Stage Stories

The website for Stage Stories: Juhi, emcee and event host. Plain HTML, CSS and
JavaScript with no build step, made to be hosted free on GitHub Pages.

## How it is put together

| Path | What it is |
| --- | --- |
| `index.html`, `about.html`, `what-i-bring.html`, `services.html`, `events.html`, `testimonials.html`, `book.html` | Page shells: the menu and an empty `<main>`. Written by `tools/make-pages.pl`, so edit the template there, not the files. |
| `content/site.json` | **Every word, price, event, testimonial and booked date on the site.** |
| `media/` | Photos. `media/samples/` are the placeholders; `media/uploads/` is where the update page puts real ones. |
| `assets/` | The design (`css/site.css`), the page code (`js/site.js`) and icons. |
| `admin/` | The update page Juhi uses to change the site herself. |
| `tools/` | A small preview server and the page generator. Not needed by the live site. |

Pages have clean addresses (`/services`, `/book`); GitHub Pages serves
`services.html` for `/services`, and so does the preview server.

## Previewing on this computer

```
perl tools/serve.pl 8160 .
```

then open <http://127.0.0.1:8160/>. The site needs to be served like this
because it reads `content/site.json`; opening the files directly will not work.

## The update page

Open `/admin/`. It has big buttons for the everyday jobs (add an event, add
photos, add a video, add a testimonial, mark dates as booked) and forms for
everything else: services and prices, the words and photos on each page, the
FAQ, contact details.

- **On the preview server** it runs in test mode and writes straight to the
  files in this folder. Nothing is published. Use it freely.
- **On the live site** it saves to the site's GitHub repository, one commit per
  save, and the site republishes itself about a minute later. It needs an
  access key the first time it is opened on a device (see below).

Photos are shrunk in the browser before upload (a large copy and a small copy),
so phone photos can be added as they are. Videos are added as YouTube or
Instagram links rather than uploaded.

Anything still marked `"sample": true` in `content/site.json` shows a small
"Sample" tag on the site. The update page lists what is left to replace under
"Before you share your site", with one button to remove all sample events,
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
Google*. It is the last item on the "Before you share your site" list.

### Setting up the update page on the live site

1. Make Juhi's access key: GitHub > Settings > Developer settings > Personal
   access tokens > **Fine-grained tokens** > Generate new token.
   Repository access: *Only select repositories* > this one.
   Permissions: *Contents* > **Read and write**. Nothing else.
2. Open `/admin/` on the live site and paste the key. Under *Contact details &
   settings > Use another device* there is a sign-in link to send to her phone.
   The key can change this one site and nothing else; if a phone is lost,
   delete the token on GitHub and make a new one.

### When the site gets its own domain

- Add the domain under Settings > Pages.
- In `tools/make-pages.pl` set `$SITE_URL` to the new address (with the
  trailing slash) and run `perl tools/make-pages.pl`. That updates the
  canonical links and the preview image used when the link is shared.
- `admin/config.js` already names the repository, which is what the update page
  uses once the address no longer ends in `github.io`.

## How enquiries reach Juhi

The Book me page shows a calendar (booked dates are set on the update page)
and an enquiry form. Where the form sends depends on what is filled in under
*Contact details & settings*:

- **WhatsApp number**: the enquiry opens in WhatsApp, written out, ready to send.
- **Email**: the same, in the visitor's email app.
- **Enquiry form key** (optional, from web3forms.com, free): the form emails
  her directly and the visitor never leaves the page.
- With none of those, visitors are pointed to Instagram messages.

## Changing the design or the page code

After editing `assets/css/site.css` or `assets/js/site.js`, raise `$VERSION` in
`tools/make-pages.pl` and run it, so returning visitors get the new files.

## Photo credits

The placeholder photos in `media/samples/` are all public-domain (CC0) images
found through Openverse. Their sources and photographers are recorded in
`media/samples/index.json`. They are stand-ins and should be replaced with
Juhi's own photos.
