import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Shell } from "@/components/shell";
import { isCounted } from "@/lib/count";
import { isSharedAddress } from "@/lib/data";

export const metadata: Metadata = { title: "Privacy" };

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-14">
      <h2 className="text-4xl leading-none tracking-tighter">{title}</h2>
      <div className="mt-5 space-y-3">{children}</div>
    </section>
  );
}

function Out({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="btn btn-small">
      {children}
    </a>
  );
}

export default function PrivacyPage() {
  const isShared = isSharedAddress;
  return (
    <Shell>
      <article className="max-w-[65ch] pt-8">
        <h1 className="giant giant-word">Privacy</h1>
        <p className="mt-8 text-xl">
          Grants Assistant is made by <Out href="https://ethernal.tech">Ethernal</Out>. It is only
          files: there is no server of ours behind it, no account and no cookies.{" "}
          {isCounted ? "We count visits, but do not know who you are." : "There are no statistics about visitors."}{" "}
          We never see your key, your ideas or the answers.
        </p>

        <Part title="What stays in your browser">
          <ul className="list-disc space-y-2 pl-5">
            <li>
              <strong>Your Gemini key.</strong>{" "}
              {isShared
                ? "It is only in the memory of the open page, and gone when you reload or close it."
                : "It is kept until you close the tab, or until you remove it if you chose to remember it on this device."}
            </li>
            <li>
              <strong>Your ideas, and what the AI wrote.</strong> They stay until you delete them, or
              until you clear the data of this site in your browser.
            </li>
            <li>
              <strong>A half-written idea.</strong> It stays until you close the tab.
            </li>
            <li>
              <strong>How many questions you sent today</strong>, with the last four characters of
              your key, for the bar that shows what is left.
            </li>
          </ul>
          <p>
            Everybody who uses this browser can read them. Do not use a shared computer.
            {isShared &&
              " Other sites at the same github.io address could also read the ideas, so leave out anything secret. Keep the page open only as long as you need it with a key."}
          </p>
        </Part>

        <Part title="What goes to Google">
          <p>
            When you press a button of the AI, your browser sends your key, what you wrote about your
            idea and the texts of the grants straight to Google&apos;s Gemini. With a free key, Google
            may use what you send to improve its products, and people there may read it. Leave out
            names, personal data and secrets.
          </p>
          <p>
            <Out href="https://ai.google.dev/gemini-api/terms">Google&apos;s terms for Gemini</Out>
          </p>
        </Part>

        <Part title="What GitHub sees">
          <p>
            The page is kept at GitHub Pages. Like every website, GitHub gets the internet address of
            your device when you open it, and stores it for security. The words you search for are a
            part of the page&apos;s address, so GitHub can get them too when you reload or share it.
          </p>
          <p>
            <Out href="https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement">
              GitHub&apos;s privacy statement
            </Out>
          </p>
        </Part>

        {isCounted && (
          <Part title="How we count visits">
            <p>
              We want to know whether this site is of use. So your browser tells the counter
              GoatCounter which page of this site you opened, from which other site you came, and that
              you asked the AI something. It does not tell what you asked, what you searched for or which
              grants you opened.
            </p>
            <p>
              Like every website, GoatCounter also gets your internet address and the name and version of
              your browser and system. From these it works out your country, and it remembers them for up
              to 8 hours so as not to count you twice. It keeps only totals, not your address. We see
              these totals.
            </p>
            <p>
              You are not counted when your browser sends the signal Global Privacy Control, or when it
              blocks GoatCounter. The site works the same.
            </p>
            <p>
              <Out href="https://www.goatcounter.com/help/privacy">GoatCounter&apos;s privacy policy</Out>
            </p>
          </Part>
        )}

        <Part title="What the answers are worth">
          <p>
            The AI can be wrong, and the grants can have changed since the last refresh. Nothing here
            is legal or financial advice. Check every condition on the official page before you
            decide.
          </p>
        </Part>
      </article>
    </Shell>
  );
}
