#!/usr/bin/perl
# Writes the page shells (index.html, about.html, ...) from one template so
# the header, fonts and meta tags can never drift apart between pages.
#
#   perl tools/make-pages.pl
#
# Everything a visitor reads comes from content/site.json at run time; these
# files only hold the <head>, the menu and an empty <main>. Re-run this after
# changing the template below, the page list, $SITE_URL or $VERSION.
use strict;
use warnings;
use File::Basename qw(dirname);
use File::Spec;

my $root = File::Spec->rel2abs(dirname(dirname(__FILE__)));

# The public address, with a trailing slash. It switches on the canonical
# link and the absolute preview-image tags that WhatsApp, Instagram and
# Facebook need to show a picture when the link is shared. Change it when the
# site moves to its own domain, e.g. "https://www.stagestories.com.au/".
my $SITE_URL = 'https://jinaynandu.github.io/stage-stories/';

# Bump when site.css or site.js change, so browsers fetch the new copy.
my $VERSION = '7';

my @pages = (
  { file => 'index.html', page => 'home',
    title => 'Stage Stories | Emcee and event host in Australia',
    desc  => "Stage Stories is Juhi, an Australia-based emcee and event host for weddings, sangeets, cultural nights, kids' parties and corporate events, in English, Hindi and Gujarati." },
  { file => 'about.html', page => 'about',
    title => 'About Juhi | Stage Stories',
    desc  => 'Meet Juhi, the emcee behind Stage Stories: a trilingual event host and storyteller based in Australia.' },
  { file => 'what-i-bring.html', page => 'bring',
    title => 'What I bring to events | Stage Stories',
    desc  => 'Three languages, a way with kids, scripts written for you and a calm hand on the run sheet. What Juhi brings to your event.' },
  { file => 'services.html', page => 'services',
    title => 'Services and prices | Stage Stories',
    desc  => "Emcee services with clear starting prices: weddings and sangeets, cultural nights, kids' parties, family celebrations and corporate events." },
  { file => 'events.html', page => 'events',
    title => 'Events | Stage Stories',
    desc  => 'Photos, videos and stories from events hosted by Juhi of Stage Stories.' },
  { file => 'testimonials.html', page => 'testimonials',
    title => 'Testimonials | Stage Stories',
    desc  => 'What couples, families and organisers say about having Juhi host their event.' },
  # The page is called "Contact me". Inside the code it keeps its first name,
  # "book" (data-page, the book() and wireBook() functions in site.js).
  { file => 'contact.html', page => 'book',
    title => 'Contact me | Stage Stories',
    desc  => "Check Juhi's availability and send a request for your wedding, party, cultural night or corporate event." },
);

# Addresses the site used to have. Each becomes a small page that forwards
# to the new one, so links people already saved or shared keep working.
my %moved = ('book.html' => 'contact');

my $template = <<'HTML';
<!doctype html>
<html lang="en-AU">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{{TITLE}}</title>
<meta name="description" content="{{DESC}}">
<meta name="theme-color" content="#fff8ee">
<meta property="og:site_name" content="Stage Stories">
<meta property="og:type" content="website">
<meta property="og:title" content="{{TITLE}}">
<meta property="og:description" content="{{DESC}}">
<meta property="og:locale" content="en_AU">
{{ABSOLUTE}}<link rel="icon" href="assets/img/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="assets/img/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,400..700;1,9..40,400..700&family=Fraunces:ital,opsz,wght,SOFT@0,9..144,400..700,0..100;1,9..144,400..700,0..100&family=Noto+Serif+Devanagari:wght@500;600&family=Noto+Serif+Gujarati:wght@500;600&display=swap" rel="stylesheet">
<link rel="stylesheet" href="assets/css/site.css?v={{VERSION}}">
</head>
<body data-page="{{PAGE}}">
<a class="skip" href="#main">Skip to content</a>
<header class="site-header">
  <div class="wrap header-inner">
    <a class="brand" href="./" aria-label="Stage Stories, home"><svg class="brand-mark" viewBox="0 0 30 34" aria-hidden="true"><path d="M3 33V15a12 12 0 0 1 24 0v18" fill="none" stroke="currentColor" stroke-width="2.600" stroke-linecap="round"/><path d="M15 11.500c.5 3.800 1.300 6.200 7.500 7.500-6.200 1.300-7 3.700-7.500 7.500-.5-3.800-1.300-6.200-7.500-7.500 6.200-1.300 7-3.700 7.500-7.500z" fill="#ffb224"/></svg><span class="brand-name">Stage <em>Stories</em></span></a>
    <nav class="nav" id="nav" aria-label="Main">
      <a href="./">Home</a>
      <a href="about">About</a>
      <a href="what-i-bring">What I bring</a>
      <a href="services">Services</a>
      <a href="events">Events</a>
      <a href="testimonials">Testimonials</a>
      <a class="btn btn-primary" href="contact">Contact me</a>
    </nav>
    <a class="btn btn-primary btn-sm header-cta" href="contact">Contact me</a>
    <button class="nav-toggle" type="button" aria-expanded="false" aria-controls="nav" aria-label="Menu"><span></span><span></span><span></span></button>
  </div>
</header>
<main id="main"></main>
<noscript><div class="wrap" style="padding:4rem 0"><h1>Stage Stories</h1><p>Juhi is an emcee and event host based in Australia, hosting weddings, cultural nights, kids' parties and corporate events in English, Hindi and Gujarati. This site needs JavaScript to show its pages. Please switch it on, or message @culture.and.cuisine on Instagram.</p></div></noscript>
<footer class="site-footer" id="footer"></footer>
<script src="assets/js/site.js?v={{VERSION}}"></script>
</body>
</html>
HTML

sub attr {
  my $s = shift;
  $s =~ s/&/&amp;/g;
  $s =~ s/"/&quot;/g;
  $s =~ s/</&lt;/g;
  return $s;
}

for my $p (@pages) {
  my $html = $template;
  my $abs = '';
  if (length $SITE_URL) {
    (my $path = $p->{file}) =~ s/\.html$//;
    $path = '' if $path eq 'index';
    $abs = qq{<link rel="canonical" href="$SITE_URL$path">\n}
         . qq{<meta property="og:url" content="$SITE_URL$path">\n}
         . qq{<meta property="og:image" content="${SITE_URL}assets/img/share.jpg">\n}
         . qq{<meta property="og:image:width" content="1200">\n}
         . qq{<meta property="og:image:height" content="630">\n}
         . qq{<meta name="twitter:card" content="summary_large_image">\n};
  }
  my %v = (
    TITLE => attr($p->{title}), DESC => attr($p->{desc}),
    PAGE => $p->{page}, VERSION => $VERSION, ABSOLUTE => $abs,
  );
  $html =~ s/\{\{(\w+)\}\}/$v{$1}/g;
  open my $fh, '>:raw', "$root/$p->{file}" or die "write $p->{file}: $!\n";
  print $fh $html;
  close $fh;
  print "wrote $p->{file}\n";
}

# The forwarding pages. The script keeps whatever followed the address
# (?date=..., #enquiry); the refresh tag covers a browser with scripts off.
for my $old (sort keys %moved) {
  my $to = $moved{$old};
  my $html = <<"HTML";
<!doctype html>
<html lang="en-AU">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Stage Stories</title>
<meta name="robots" content="noindex">
<script>location.replace('$to' + location.search + location.hash);</script>
<meta http-equiv="refresh" content="0; url=$to">
</head>
<body>
<p style="font: 1rem/1.5 system-ui, sans-serif; padding: 2rem"><a href="$to">This page has moved. Continue to Stage Stories.</a></p>
</body>
</html>
HTML
  open my $fh, '>:raw', "$root/$old" or die "write $old: $!\n";
  print $fh $html;
  close $fh;
  print "wrote $old (forwards to $to)\n";
}
