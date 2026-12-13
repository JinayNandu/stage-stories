#!/usr/bin/perl
# Local preview server for the Stage Stories website. Core modules only, so
# it runs with any perl 5 (the one bundled with Git is enough).
#
#   perl tools/serve.pl [--lan] [port] [docroot]
#
# It serves the site the way GitHub Pages does:
#   - a folder serves its index.html (and /admin redirects to /admin/)
#   - /services serves services.html
#   - an unknown path gets 404.html
#
# and adds ONE thing Pages does not have: a small write endpoint under
# /__local/ so the update page (admin/) can be tried on this computer
# without touching GitHub. That endpoint
#   - exists only on the loopback server (never with --lan),
#   - writes only inside content/ and media/,
#   - needs a custom header, so no other web page can call it (a PUT with
#     a custom header is preflighted, and this server answers no preflight).
use strict;
use warnings;
use IO::Socket::IP;
use IO::Select;
use File::Spec;
use File::Path qw(make_path);
use File::Basename qw(dirname);

# A browser that gives up mid-response would otherwise kill this process.
$SIG{PIPE} = 'IGNORE';

my $lan = 0;
@ARGV = grep { $_ eq '--lan' ? (($lan = 1), 0) : 1 } @ARGV;

my $port = shift // 8160;
my $root = shift // '.';
$root = File::Spec->canonpath(File::Spec->rel2abs($root));
$root = join('/', split(/\x5C/, $root, -1));   # \x5C is a backslash
$root =~ s{/$}{};

my %MIME = (
  html  => 'text/html; charset=utf-8',
  js    => 'text/javascript; charset=utf-8',
  mjs   => 'text/javascript; charset=utf-8',
  json  => 'application/json; charset=utf-8',
  css   => 'text/css; charset=utf-8',
  svg   => 'image/svg+xml',
  png   => 'image/png',
  jpg   => 'image/jpeg',
  jpeg  => 'image/jpeg',
  webp  => 'image/webp',
  mp4   => 'video/mp4',
  m4v   => 'video/mp4',
  webm  => 'video/webm',
  gif   => 'image/gif',
  ico   => 'image/x-icon',
  woff2 => 'font/woff2',
  xml   => 'application/xml; charset=utf-8',
  txt   => 'text/plain; charset=utf-8',
  md    => 'text/plain; charset=utf-8',
  webmanifest => 'application/manifest+json',
);

# Loopback only (both families: Chrome on Windows tries ::1 first), unless
# --lan asks for the whole network so a phone on the same Wi-Fi can look.
my @binds = $lan ? ('0.0.0.0') : ('127.0.0.1', '::1');
my @srv;
for my $addr (@binds) {
  my $s = IO::Socket::IP->new(
    LocalHost => $addr, LocalPort => $port,
    Proto => 'tcp', Listen => 64, ReuseAddr => 1,
  );
  push @srv, $s if $s;
}
die "listen $port: $!\n" unless @srv;
my $sel = IO::Select->new(@srv);
$| = 1;

sub lan_ip {
  my $s = IO::Socket::IP->new(
    PeerAddr => '8.8.8.8', PeerPort => 53, Proto => 'udp'
  ) or return undef;
  my $ip = $s->sockhost;
  close $s;
  return ($ip && $ip !~ /^127\./) ? $ip : undef;
}

if ($lan) {
  my $ip = lan_ip();
  print "\n  Stage Stories -- shared on this network\n";
  print "  " . ('-' x 44) . "\n";
  printf "  On this computer   http://127.0.0.1:%d/\n", $port;
  if ($ip) { printf "  On your phone      http://%s:%d/\n", $ip, $port }
  else     { print  "  On your phone      no network address found -- are you on Wi-Fi?\n" }
  print "\n  The phone must be on the SAME Wi-Fi, and this window must stay open.\n";
  print "  (The update page cannot save in this mode.)\n";
  print "  " . ('-' x 44) . "\n\n";
}
printf "serving %s on http://127.0.0.1:%d/\n", $root, $port;

sub respond {
  my ($c, $status, $type, $body, $extra) = @_;
  print $c "HTTP/1.1 $status\r\n"
         . "Content-Type: $type\r\n"
         . "Content-Length: " . length($body) . "\r\n"
         . ($extra // '')
         . "Cache-Control: no-store\r\n"
         . "Connection: close\r\n\r\n";
  print $c $body;
}

sub url_decode {
  my $s = shift // '';
  $s =~ tr/+/ /;
  $s =~ s/%([0-9A-Fa-f]{2})/chr(hex($1))/ge;
  return $s;
}

sub slurp {
  my $file = shift;
  open my $fh, '<:raw', $file or die "open $file\n";
  local $/;
  my $body = <$fh>;
  close $fh;
  return $body;
}

# ---- the local write endpoint -------------------------------------------
sub handle_local {
  my ($c, $method, $path, $query, $hdr) = @_;

  return respond($c, '403 Forbidden', 'application/json', '{"ok":false,"error":"not available with --lan"}')
    if $lan;

  # Same-origin only. A browser always sends Origin on PUT/DELETE.
  my $origin = $hdr->{origin} // '';
  if (length $origin && $origin !~ m{^http://(?:127\.0\.0\.1|localhost|\[::1\]):\Q$port\E$}) {
    return respond($c, '403 Forbidden', 'application/json', '{"ok":false,"error":"wrong origin"}');
  }

  if ($path eq '/__local/ping' && $method eq 'GET') {
    return respond($c, '200 OK', 'application/json', '{"ok":true}');
  }

  if ($path eq '/__local/file' && ($method eq 'PUT' || $method eq 'DELETE')) {
    return respond($c, '403 Forbidden', 'application/json', '{"ok":false,"error":"missing header"}')
      unless ($hdr->{'x-stage-local'} // '') eq '1';

    my ($rel) = ($query // '') =~ /(?:^|&)path=([^&]*)/;
    $rel = url_decode($rel);
    my $ok = $rel =~ m{^(?:content|media)/[A-Za-z0-9._/-]+$}
          && $rel !~ m{\.\.}
          && $rel !~ m{/$}
          && $rel !~ m{//};
    return respond($c, '400 Bad Request', 'application/json', '{"ok":false,"error":"path not allowed"}')
      unless $ok;

    my $file = "$root/$rel";

    if ($method eq 'DELETE') {
      unlink $file if -f $file;
      print "local  DELETE $rel\n";
      return respond($c, '200 OK', 'application/json', '{"ok":true}');
    }

    my $len = $hdr->{'content-length'} // 0;
    return respond($c, '413 Payload Too Large', 'application/json', '{"ok":false,"error":"too large"}')
      if $len > 40 * 1024 * 1024;

    my $body = '';
    my $left = $len;
    while ($left > 0) {
      my $n = read($c, my $buf, $left > 65536 ? 65536 : $left);
      last unless $n;
      $body .= $buf;
      $left -= $n;
    }
    die "short body\n" if $left;

    make_path(dirname($file));
    open my $fh, '>:raw', $file or die "write $file\n";
    print $fh $body;
    close $fh;
    print "local  PUT $rel (" . length($body) . ")\n";
    return respond($c, '200 OK', 'application/json', '{"ok":true}');
  }

  return respond($c, '404 Not Found', 'application/json', '{"ok":false,"error":"unknown"}');
}

# ---- main loop -----------------------------------------------------------
while (1) {
  my @ready = $sel->can_read or next;
  for my $lsn (@ready) {
    my $c = $lsn->accept or next;
    binmode $c;

    # Never let one bad client take the server down.
    eval {
      my $req = <$c>;
      die "empty\n" unless defined $req;

      my %hdr;
      while (my $h = <$c>) {
        last if $h =~ /^\r?\n$/;
        $hdr{lc $1} = $2 if $h =~ /^([^:\s]+):\s*(.*?)\r?\n$/;
      }

      my ($method, $target) = $req =~ m{^([A-Z]+)\s+(\S+)\s+HTTP};
      die "unsupported\n" unless defined $target && length $target;

      my ($path, $query) = split /\?/, $target, 2;

      if ($path =~ m{^/__local/}) {
        handle_local($c, $method, $path, $query, \%hdr);
        return 1;
      }

      die "unsupported\n" unless $method eq 'GET' || $method eq 'HEAD';

      my $raw_path = $path;
      $path = url_decode($path);
      $path = '/index.html' if $path eq '/' || $path eq '';

      my @parts = grep { length && $_ ne '.' && $_ ne '..' } split m{/}, $path;
      my $file  = join('/', $root, @parts);

      # GitHub Pages sends /admin to /admin/ so relative links inside the
      # folder resolve; do the same or the local preview lies.
      if (-d $file && $path !~ m{/$}) {
        respond($c, '301 Moved Permanently', 'text/plain', 'Moved',
                "Location: $raw_path/" . (defined $query ? "?$query" : '') . "\r\n");
        print "301 $path\n";
        return 1;
      }

      if (-d $file)                           { $file .= '/index.html' }
      elsif (!-f $file && -f "$file.html")    { $file .= '.html' }

      if (index($file, $root) != 0 || !-f $file) {
        my $nf = "$root/404.html";
        if (-f $nf) { respond($c, '404 Not Found', $MIME{html}, slurp($nf)) }
        else        { respond($c, '404 Not Found', 'text/plain', 'Not found') }
        print "404 $path\n";
      }
      else {
        my ($ext) = $file =~ /\.([A-Za-z0-9]+)$/;
        my $type  = $MIME{lc($ext // '')} // 'application/octet-stream';
        my $body  = slurp($file);
        my $total = length $body;
        # A video player asks for a file in pieces ("Range: bytes=100-") and
        # cannot skip forwards or backwards unless it gets them, as it does
        # from GitHub Pages.
        if (($hdr{range} // '') =~ /^bytes=(\d*)-(\d*)$/ && (length $1 || length $2)) {
          my ($from, $to) = ($1, $2);
          if (!length $from) { $from = $total - $to; $from = 0 if $from < 0; $to = $total - 1; }
          elsif (!length $to || $to > $total - 1) { $to = $total - 1; }
          if ($from > $to) {
            respond($c, '416 Range Not Satisfiable', 'text/plain', '', "Content-Range: bytes */$total\r\n");
          }
          else {
            print $c "HTTP/1.1 206 Partial Content\r\nContent-Type: $type\r\n"
                   . "Content-Length: " . ($to - $from + 1) . "\r\n"
                   . "Content-Range: bytes $from-$to/$total\r\nAccept-Ranges: bytes\r\n"
                   . "Cache-Control: no-store\r\nConnection: close\r\n\r\n";
            print $c substr($body, $from, $to - $from + 1) unless $method eq 'HEAD';
          }
          print "206 $path ($from-$to of $total)\n";
          return 1;
        }
        if ($method eq 'HEAD') {
          print $c "HTTP/1.1 200 OK\r\nContent-Type: $type\r\n"
                 . "Content-Length: " . length($body) . "\r\n"
                 . "Cache-Control: no-store\r\nConnection: close\r\n\r\n";
        } else {
          respond($c, '200 OK', $type, $body);
        }
        print "200 $path (" . length($body) . ")\n";
      }
      1;
    };
    my $err = $@;
    print "dropped: $err" if $err && $err !~ /^(?:empty|unsupported)\n/;
    close $c;
  }
}
