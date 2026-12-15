# How to update the website

There are two ways. **Use the first one.**

---

## 1. The dashboard (what you'll actually use)

Go to **vanderbiltccg.com/dashboard**, sign in, and click **Edit site**.

No password — you sign in as yourself through Cloudflare. If you can't get in,
ask whoever runs the Cloudflare account to add your email (see `DEPLOY.md`,
"Handing it to next year's board").

Six tabs cover almost everything the club changes year to year:

### Apply link
The single most important one. Change the Google Form URL here when you make a
new form — **every Apply button on the site updates at once**, and click
tracking keeps working with no extra steps.

The dashboard won't let you save **Open** with the link left blank.

You can also flip applications **Open / Closed**. Closed does two things:

* On the **Apply page**, the normal hero and "Ready when you are" block are
  replaced by a dedicated **closed screen** — a badge reading *Applications
  closed*, your heading, a paragraph, an optional line about when you reopen,
  and a button (Instagram by default).
* **Everywhere else** — home, Our Team, Deal Reports — each Apply button turns
  into your short closed message plus a link through to that screen.

The whole closed screen is edited in the same tab, in **The closed screen**
card underneath. You can write it while applications are still open: it just
sits there unused until you flip the switch, so you are not drafting copy in a
hurry on the day you close. The checkbox at the bottom decides whether the FAQs
stay on the page while you are closed — leave it on unless the answers have
gone stale.

### Exec team
Edit names, roles, emails, LinkedIn URLs and bios for the executive board and
the senior advisory board. **Change** on a headshot uploads a new photo. Arrows
reorder people, ✕ removes them, **+ Add person** adds one.

Each group's heading on the Our Team page (e.g. *Executive Board 2026*) is
editable here too, so remember to change the year. **Contact email** sets where
the "Email us" link at the bottom of every page goes; left blank, it uses the
first board member who lists an email.

Portrait photos look best. Max 8 MB, though smaller loads faster — if a photo is rejected, open it in
Preview, *Tools → Adjust Size*, set the width to about 800 pixels, and save.

### Analyst classes
One class per block, **one name per line**. Use **+ Add a class** for a new
semester; the top block shows first on the Our Team page. The count updates as
you type.

### Deal reports
**+ Upload a report** adds a PDF (max 8 MB) to the top of the list; then fill in
its title, date and type. The order here is the order on the Deal Reports page,
so use the arrows to move things. `type` fills the filter buttons: reuse one
(`M&A`, `Take-Private`, `Venture`, `Real Estate`) or type a new one and a filter
button appears by itself.

### Mission & FAQs
The three mission pillars on the homepage, and the questions on the Apply page.

### Logo slider
The scrolling row of firm logos on the homepage. **+ Add a logo** uploads an
image and adds it. PNG with a transparent background works best — the homepage
renders these in white, so a dark logo on transparency is ideal.

### Saving
A bar appears at the bottom as soon as you change anything. Press **Save
changes**; the live site updates within about 30 seconds. **Undo last save**
rolls back to the previous version if you make a mess.

If you close the tab with unsaved changes, the browser will warn you.

---

## 2. Editing the files on GitHub (rare)

A few fixed lines, such as the big homepage headline and the page
introductions, are written straight into the `.html` files. Open the file on
GitHub, click the **pencil** icon, change the words, and **Commit changes**. The
site rebuilds in about a minute.

### Don't edit `data/site.json` to change the site

`data/site.json` was only the **starting point**. The first time anyone pressed
Save in the dashboard, the dashboard's version replaced **all** of it, and that
is what visitors see. Editing the file now changes nothing on the live site. It
is kept as a backup for when the dashboard's version can't be reached.

---

## Where everything lives

| Path | What it is |
|---|---|
| `data/site.json` | Backup copy of the content. Not what visitors normally see. |
| `index.html` `team.html` `deal-reports.html` `apply.html` | The four public pages |
| `dashboard.html` | Analytics + the site editor (staff only) |
| `assets/js/site.js` | Fills the public pages with content |
| `assets/js/admin.js` | The editor in the dashboard |
| `assets/js/track.js` | The only file that talks to analytics |
| `functions/api/` | Server endpoints. Anything under `admin/` requires sign-in. |
| `reports/` | Deal report PDFs |

## Previewing on your own laptop

```bash
cd ~/vanderbilt-ccg-site && python3 -m http.server 8788
```

Then open <http://127.0.0.1:8788>. The `/api/*` routes only exist on Cloudflare,
so locally the site falls back to `data/site.json` and the dashboard won't load
data. That's expected.
