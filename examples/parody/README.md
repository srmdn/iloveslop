# Worked brief and make example

One fictional source page, two outputs. The source is a tidy plant shop called
Fern & Fable. It is readable on purpose so the examples show what the tool does
to a page that was never slop.

- `fern-and-fable.html`: the source page. It scores 40/100 and is rejected.
- `brief.md`: the output of `iloveslop brief` for that page. The local file URL
  is rewritten to a relative path so the committed example does not carry a
  machine path.
- `slop.html`: the output of `iloveslop make` for the same page with the
  green-lime palette. It scores 90/100 inside this repository because R33 reads
  the git history, and 93/100 outside a repository.

Regenerate both files from the repository root:

```
node bin/slopcheck.js brief examples/parody/fern-and-fable.html -o examples/parody/brief.md
node bin/slopcheck.js make examples/parody/fern-and-fable.html --palette green-lime -o examples/parody/slop.html
```

Then replace the absolute `file://` path at the top of `brief.md` with
`examples/parody/fern-and-fable.html`.

The starter is a starting point, not a finished parody. It has no scripts, so
R18 and R25 are expected misses. The `reslop` skill and the five build skills
take it from here.

No real brand, customer, or asset is used. The shop is fictional.
