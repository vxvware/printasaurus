import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Printer,
  Scissors,
} from "lucide-react";
import { BookBuddy } from "./BookBuddy";

const printCommand = `lp -d "YOUR_PRINTER" -n 1 \\
  -o media=Letter \\
  -o sides=two-sided-short-edge \\
  -o number-up=1 \\
  -o print-scaling=none \\
  -o fit-to-page=false \\
  -o outputorder=normal \\
  -o job-sheets=none \\
  -- "/path/to/printasaurus-booklet.pdf"`;

const epsonCommand = `lp -d "ET-M1170-Series" -n 1 \\
  -o PageSize=Letter \\
  -o MediaType=PLAIN_HIGH \\
  -o print-quality=5 \\
  -o InputSlot=Cassette \\
  -o Duplex=DuplexTumble \\
  -o sides=two-sided-short-edge \\
  -o number-up=1 \\
  -o print-scaling=none \\
  -o fit-to-page=false \\
  -o outputorder=normal \\
  -o job-sheets=none \\
  -- "$HOME/Downloads/printasaurus-booklet.pdf"`;

export function Guides({ article = false }: { article?: boolean }) {
  if (!article) {
    return (
      <main className="guides-page guide-library">
        <div className="guides-intro">
          <div>
            <p className="eyebrow">
              <BookOpen size={16} /> THE WORKSHOP NOTEBOOK
            </p>
            <h1>
              A little know-how.
              <br />
              <em>A lot of possibilities.</em>
            </h1>
            <p>
              From a PDF on your screen to a booklet in your hands. Practical
              guides for making things with paper.
            </p>
          </div>
          <BookBuddy />
        </div>
        <a className="guide-card" href="#/guides/duplex-booklet">
          <div className="guide-card-icon">
            <Printer size={48} aria-hidden="true" />
          </div>
          <div>
            <span className="eyebrow">GUIDE 01 · START HERE</span>
            <h2>Your first duplex booklet</h2>
            <p>
              Gather a few supplies, print from Google Chrome or the command
              line, then fold and staple your little book.
            </p>
            <span className="guide-card-cta">
              Let’s make a booklet <ArrowRight size={18} />
            </span>
          </div>
        </a>
        <p className="guides-future">
          More workshop notes are on the way: papers and printers, comic-style
          covers, colouring books, presentation slide booklets, and binding.
        </p>
        <a className="button" href="#/">
          Back to making <ArrowRight size={16} />
        </a>
      </main>
    );
  }

  return (
    <main className="guides-page duplex-guide">
      <a className="guide-back" href="#/guides">
        <ArrowLeft size={16} /> All guides
      </a>
      <header className="guide-heading">
        <p className="eyebrow">GUIDE 01 · PRINT, FOLD, READ</p>
        <h1>Your first duplex booklet</h1>
        <p>
          A few sheets of paper, a printer that prints both sides, and something
          you want to read. Start with a small booklet of 8–16 pages.
        </p>
      </header>

      <section className="guide-section supplies-section">
        <h2>
          <Scissors size={23} /> Gather your supplies
        </h2>
        <p>
          Use what you already have. These are examples to help you shop, not a
          requirement to buy these brands.
        </p>
        <ul className="supplies-list">
          <li>
            <strong>An automatic duplex printer.</strong> Check that it can
            print both sides of your chosen paper. You can start with black and
            white.
          </li>
          <li>
            <strong>Plain Letter or A4 paper.</strong> For a first test, use
            paper approved for your printer’s duplex unit.{" "}
            <a
              href="https://www.staples.com/hammermill-copy-plus-8-5-x-11-copy-paper-20-lbs-92-brightness-500-sheets-ream-105007/product_122408"
              target="_blank"
              rel="noreferrer"
            >
              Hammermill Copy Plus, Letter, 20 lb / 75 gsm
            </a>{" "}
            is one everyday option. For A4, buy A4 instead. This gets you
            started; paper with a vintage comic feel is a separate materials
            experiment.
          </li>
          <li>
            <strong>A long-reach booklet stapler.</strong> It needs to reach the
            centre fold: 5½ inches from the edge for Letter, or 148.5 mm for A4.
            The{" "}
            <a
              href="https://www.dickblick.com/products/swingline-long-reach-stapler/"
              target="_blank"
              rel="noreferrer"
            >
              Swingline Long Reach stapler
            </a>{" "}
            has a 12-inch reach and an adjustable guide. Its{" "}
            <a
              href="https://www.swingline.com/p/staplers/heavy-duty-and-specialty-staplers/long-reach-stapler-12-inch-reach-20-sheets-black-s7034121a/"
              target="_blank"
              rel="noreferrer"
            >
              manufacturer rating
            </a>{" "}
            is up to 20 sheets; thicker paper reduces capacity. A folded,
            unstapled test is fine too.
          </li>
          <li>
            <strong>Compatible staples.</strong> The stapler above uses{" "}
            <a
              href="https://www.officedepot.com/a/products/458221051/Swingline-SF-4-Premium-Staples-14/"
              target="_blank"
              rel="noreferrer"
            >
              Swingline S.F. 4 staples with ¼-inch legs
            </a>
            . Match staples to your own stapler if you use a different model.
          </li>
          <li>
            <strong>A ruler, plus an optional folding tool.</strong> A clean
            spoon back works for creasing. You can add a bone folder later. No
            cutter or special cover stock is needed for this first booklet.
          </li>
        </ul>
      </section>

      <section className="guide-section">
        <span className="guide-step">1</span>
        <h2>Make your print-ready PDF</h2>
        <ol>
          <li>
            <a href="#/">Open Printasaurus</a> and choose a PDF, or try the
            sample booklet. Visiting these guides in the same tab keeps your
            booklet edits; reloading the tab does not.
          </li>
          <li>
            Crop unwanted margins in <strong>Crop margins</strong> and apply the
            crop. Add a cover or extra pages in <strong>Arrange pages</strong>{" "}
            if you like.
          </li>
          <li>
            Go to <strong>Print & export</strong>. Choose{" "}
            <strong>Booklet · automatic duplex</strong> and match{" "}
            <strong>Paper size</strong> to the paper in your tray.
          </li>
          <li>
            For a short booklet, set <strong>Folded sections</strong> to{" "}
            <strong>One booklet</strong>. Keep enough outer margin for your
            printer’s unprintable edges.
          </li>
          <li>
            Generate the PDF, check the <strong>Print sheets</strong> preview,
            and download it.
          </li>
        </ol>
        <aside className="guide-note">
          <strong>The page order is supposed to look unusual.</strong>{" "}
          Printasaurus has already placed two booklet pages on each landscape
          PDF page. One PDF page is one side of a sheet. Keep the exported order
          and turn off any additional booklet or multiple-pages layout in the
          print dialog.
        </aside>
      </section>

      <section className="guide-section">
        <span className="guide-step">2</span>
        <h2>Give your printer a two-sheet rehearsal</h2>
        <p>
          In <strong>Print & export</strong>, select{" "}
          <strong>Make a two-sheet printer test</strong>, then download that
          test PDF. Print it using either method below. Fold and nest the two
          sheets: the numbers should read in order, with every page upright.
        </p>
        <p>
          Start with <strong>flip on short edge</strong>. If the backs are
          upside down, check that the job is landscape and the driver is using
          short-edge duplex. If your printer still needs a correction, use the
          app’s <strong>Printer adjustments</strong> and repeat the test.
        </p>
        <p>
          Once the test works,{" "}
          <strong>generate and download your booklet again</strong> to replace
          the test output.
        </p>
      </section>

      <section className="guide-section">
        <span className="guide-step">3</span>
        <h2>Print from Google Chrome</h2>
        <p>
          Open the <strong>downloaded PDF</strong> in Chrome. Press{" "}
          <kbd>Ctrl</kbd> + <kbd>P</kbd> on Linux or Windows, or <kbd>⌘</kbd> +{" "}
          <kbd>P</kbd> on macOS. Choose your physical printer as the
          destination.
        </p>
        <dl className="guide-settings">
          <div>
            <dt>Paper</dt>
            <dd>Letter or A4, matching your export and tray</dd>
          </div>
          <div>
            <dt>Layout</dt>
            <dd>Landscape; the exported PDF is already landscape</dd>
          </div>
          <div>
            <dt>Pages per sheet</dt>
            <dd>1 — each PDF page already contains two booklet pages</dd>
          </div>
          <div>
            <dt>Scale</dt>
            <dd>
              Actual size / 100%, or Fit to paper when PDF and paper sizes match
            </dd>
          </div>
          <div>
            <dt>Two-sided</dt>
            <dd>On · flip on short edge</dd>
          </div>
          <div>
            <dt>Page selection</dt>
            <dd>All pages, normal order, one copy for your first run</dd>
          </div>
        </dl>
        <p>
          Some controls live under <strong>More settings</strong>; available
          options depend on the printer and operating system. If duplex is
          missing, try <strong>Print using system dialog</strong> and check the
          printer’s properties. Make sure additional booklet layout is off.{" "}
          <a
            href="https://support.google.com/chrome/answer/1069693?hl=en"
            target="_blank"
            rel="noreferrer"
          >
            Google’s printing help
          </a>{" "}
          covers opening the print dialog.
        </p>

        <aside className="guide-note scaling-gotcha">
          <strong>
            The margin gotcha: “Fit to paper” and “fit-to-page” differ.
          </strong>
          <p>
            Chrome’s <strong>Fit to paper</strong> scales to the full sheet.
            CUPS’s <code>fit-to-page</code> scales to the smaller printable area
            inside the printer’s margins. The command-line version can therefore
            make your pictures smaller and your margins wider, even though the
            names sound alike.
          </p>
          <p>
            For a Letter PDF on Letter paper, or A4 on A4, use{" "}
            <strong>Actual size / 100%</strong> in Chrome and{" "}
            <code>print-scaling=none</code> plus <code>fit-to-page=false</code>{" "}
            in CUPS. With matching page sizes, this should match Chrome’s Fit to
            paper. If something clips, increase the app’s outer margin and
            export again; the printer still cannot print beyond its physical
            printable area.
          </p>
          <p>
            Also check that Chrome and your command are opening the exact same
            file. Two downloads with the same name in different folders can have
            different crops and content sizes. No print setting can make those
            exports equivalent.
          </p>
          <p>
            These settings preserve the margins in your exported PDF. To make
            the content larger still, adjust the crop and print margins in
            Printasaurus.{" "}
            <a
              href="https://chromium.googlesource.com/chromium/src/+/a1cf88e7c61a35b1ac8ecc65b3924d68d67edf1e/components/printing/renderer/print_render_frame_helper.cc"
              target="_blank"
              rel="noreferrer"
            >
              Chrome’s scaling implementation
            </a>{" "}
            distinguishes paper size from printable area.
          </p>
        </aside>
      </section>

      <section className="guide-section">
        <h2>Or print from the command line</h2>
        <p>
          On Linux or macOS with CUPS and a configured printer, list your
          queues:
        </p>
        <pre tabIndex={0} aria-label="List printers command">
          <code>lpstat -p -d</code>
        </pre>
        <p>
          Replace <code>YOUR_PRINTER</code> with the queue name and use the path
          to your downloaded booklet. Change <code>media=Letter</code> to{" "}
          <code>media=A4</code> for an A4 export. This command submits one copy
          to the printer:
        </p>
        <pre tabIndex={0} aria-label="Duplex booklet print command">
          <code>{printCommand}</code>
        </pre>
        <p>
          The PDF is already landscape. The command keeps its size, uses one PDF
          page per side, and asks for short-edge duplex. The no-scaling options
          avoid the extra shrinkage described above; driver support varies, so
          run the two-sheet test first.
        </p>
        <p>
          Inspect driver-specific options with{" "}
          <code>lpoptions -p "YOUR_PRINTER" -l</code>. To stop a submitted job,
          use <code>cancel JOB_ID</code>, replacing <code>JOB_ID</code> with the
          request ID returned by <code>lp</code>. See the{" "}
          <a
            href="https://www.cups.org/doc/options.html"
            target="_blank"
            rel="noreferrer"
          >
            CUPS command-line guide
          </a>{" "}
          and{" "}
          <a
            href="https://github.com/OpenPrinting/cups-filters/blob/master/README.md"
            target="_blank"
            rel="noreferrer"
          >
            OpenPrinting’s filter documentation
          </a>{" "}
          for options and scaling support.
        </p>
        <details className="guide-details">
          <summary>Epson ET-M1170: Linux driver example</summary>
          <p>
            For the Epson ESC/P-R driver, this adds high-quality plain-paper
            mode and explicitly selects short-edge duplex.{" "}
            <code>ET-M1170-Series</code> is an example queue name; use the one
            reported on your computer. These driver-specific options may differ
            with AirPrint or another driver.
          </p>
          <pre tabIndex={0} aria-label="Epson ET-M1170 print command">
            <code>{epsonCommand}</code>
          </pre>
          <p>
            Change the filename to yours. Keep both no-scaling options to avoid
            shrinking the booklet to the printable area.
          </p>
        </details>
      </section>

      <section className="guide-section">
        <span className="guide-step">4</span>
        <h2>Fold, staple, enjoy</h2>
        <ol>
          <li>
            Let the ink dry. Fold each sheet in half across the middle of the
            landscape spread, bringing the short edges together.
          </li>
          <li>
            Nest the sheets so the cover wraps around the others and the booklet
            reads in order. If you exported several folded sections, keep each
            section separate.
          </li>
          <li>
            Open the booklet flat, outside cover facing up. Set your long-reach
            stapler’s guide so the staple lands on the centre crease.
          </li>
          <li>
            Staple twice along the crease, roughly a quarter of the way from
            each end. The staple legs should close on the inside centre spread.
            Close the booklet and press the fold.
          </li>
        </ol>
        <p>
          Each physical sheet gives you four booklet pages: a 16-page booklet
          uses four sheets and an 8-page exported PDF. Extra blank pages make
          the page count a multiple of four.
        </p>
      </section>

      <section className="guide-section guide-troubleshooting">
        <h2>A quick fix if something looks off</h2>
        <dl>
          <dt>Four tiny pages on each side?</dt>
          <dd>
            Set the printer’s pages-per-sheet to 1 and turn off its booklet
            layout.
          </dd>
          <dt>Pictures smaller than in Chrome?</dt>
          <dd>
            Remove <code>fit-to-page</code>. Use the no-scaling command above
            and confirm the PDF and loaded paper are the same size. Also check
            the full file paths: identically named downloads may have different
            crops.
          </dd>
          <dt>Upside-down backs?</dt>
          <dd>
            Check landscape and short-edge duplex. Repeat the two-sheet test
            before printing the whole booklet.
          </dd>
          <dt>Clipped text?</dt>
          <dd>
            Give the printer more room by increasing Printasaurus’s outer margin
            and exporting again.
          </dd>
        </dl>
      </section>
      <div className="guide-finish">
        <BookOpen size={25} />
        <p>Ready to give a PDF a life on paper?</p>
        <a className="button primary" href="#/">
          Make a booklet <ArrowRight size={16} />
        </a>
      </div>
    </main>
  );
}
