// Where the update page saves to: the GitHub repository that holds this site.
//
// On a github.io address (https://<owner>.github.io/<repo>/) the owner and
// repo are read from the address itself and those two values are ignored.
// They matter once the site is on its own domain, where the address no longer
// says which repository it came from.
window.STAGE_ADMIN = {
  owner: 'JinayNandu',
  repo: 'stage-stories',
  // The branch GitHub Pages publishes from.
  branch: 'gh-pages',
  // Who each save is recorded as. GitHub's no-reply address for the account
  // that owns the repository, so no personal email appears in its history.
  author: { name: 'Stage Stories update page', email: '92159286+JinayNandu@users.noreply.github.com' },
};
