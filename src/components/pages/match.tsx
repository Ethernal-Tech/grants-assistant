"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { AiForm } from "@/components/ai-form";
import { Allowance } from "@/components/allowance";
import { Blank } from "@/components/blank";
import { Coin, wholeCoin } from "@/components/coin";
import { GrantDetails } from "@/components/grant/details";
import { ideasName } from "@/components/grant/ideas";
import { Backup } from "@/components/idea/backup";
import { IdeaDetails } from "@/components/idea/details";
import { KeepDraft } from "@/components/keep-draft";
import { KeyForm } from "@/components/key-form";
import { Note, Notes } from "@/components/note";
import { SectorField } from "@/components/sector-field";
import { Shell } from "@/components/shell";
import { SideWindow } from "@/components/side-window";
import { useGrants } from "@/components/use-grants";
import { ideasSchema } from "@/lib/ai/ideas";
import { match } from "@/lib/ai/match";
import { problems, problemText } from "@/lib/ai/problems";
import { formatDate } from "@/lib/grants/format";
import { entryNote, todayInBrussels } from "@/lib/grants/live";
import {
  countries,
  fundings,
  maxDescription,
  readProfile,
  type Profile,
} from "@/lib/match/profile";
import { useJob } from "@/lib/jobs";
import { MOST_IDEAS, saveIdea, useIdeas, useKey } from "@/lib/store";
import { useWritten } from "@/lib/written";

/** The answers as they stand in the sentence of the form. */
const said = {
  organisation: {
    startup: "a startup",
    sme: "a small or medium company",
    research: "a research organisation or university",
    ngo: "a non-profit organisation",
    public: "a public body",
    individual: "only one person",
  },
  stage: {
    idea: "an idea",
    prototype: "a prototype",
    pilot: "a pilot",
    market: "ready for the market",
    scaling: "already growing",
  },
  funding: {
    "50k": "under €50,000",
    "500k": "€50,000 to €500,000",
    "2500k": "€500,000 to €2.5 million",
    more: "over €2.5 million",
  },
} satisfies { [name in "organisation" | "stage" | "funding"]: Record<Profile[name], string> };
/** The paper of an idea goes by the money it needs, as with the grants. */
const paperFor: Record<Profile["funding"], string> = {
  "50k": "paper-red",
  "500k": "paper-blue",
  "2500k": "paper-orange",
  more: "paper-green",
};

/** Each answer brings a sixth of the coin, and the idea brings it word by word. */
function answered(): number {
  const value = (id: string) =>
    (document.getElementById(id) as HTMLSelectElement | HTMLTextAreaElement | null)?.value.trim() ?? "";
  const chosen = ["organisation", "country", "sector", "stage", "funding"].filter((id) => value(id));
  return (chosen.length + Math.min(1, value("description").length / 80)) / 6;
}

function Choice({
  id,
  label,
  empty,
  options,
  value,
}: {
  id: string;
  label: string;
  empty: string;
  options: [value: string, name: string][];
  value: string | undefined;
}) {
  return (
    <Blank id={id} name={id} label={label} required defaultValue={value ?? ""}>
      <option value="" disabled>
        {empty}
      </option>
      {options.map(([key, name]) => (
        <option key={key} value={key}>
          {name}
        </option>
      ))}
    </Blank>
  );
}

export function MatchPage() {
  const params = useSearchParams();
  const router = useRouter();
  const key = useKey();
  const ideas = useIdeas();
  const list = useGrants();
  const [now] = useState(() => new Date());
  const busy = useJob("match")?.running ?? false;
  const coinView = useCallback(
    ({ clientWidth: w, clientHeight: h }: HTMLCanvasElement) => ({
      ...wholeCoin,
      coin: { x: w / 2, y: h / 2, r: Math.min(w, h) * 0.44 },
      // It spins while the AI reads.
      spin: busy ? 0.7 : 0,
      filled: answered(),
    }),
    [busy],
  );
  const grants = list && list !== "failed" ? list.grants : [];

  // Where the form starts from: an idea of the visitor, or one that the AI wrote for a grant.
  const earlier = ideas.find(({ id }) => id === params.get("from"));
  const start = params.get("start");
  const time = params.get("v");
  const written = useWritten(ideasName(start ?? ""), ideasSchema, "");
  // Ideas that were written later take the same places.
  const suggested =
    written && `${written.writtenAt.getTime()}` === time
      ? written.content.ideas[Number(params.get("n")) - 1]
      : undefined;
  let old: Partial<Profile> | undefined = earlier?.profile;
  let origin = earlier ? `from=${earlier.id}` : "";
  if (!earlier && start && suggested) {
    const { sector, description } = suggested;
    old = { sector: sector || undefined, description, stage: "idea" };
    origin = `${new URLSearchParams({ start, n: params.get("n")!, v: time! })}`;
  }
  const startGrant = grants.find(({ id }) => id === start);

  // Stays in every address, so that the form keeps what was changed in it.
  const closeHref = origin ? `/match/?${origin}` : "/match/";
  const ideaHref = (id: string) => `${closeHref}${origin ? "&" : "?"}idea=${id}`;

  // The answer can come when the visitor has gone to another page, and must not pull them back.
  const isHere = useRef(true);
  useEffect(() => {
    isHere.current = true;
    return () => {
      isHere.current = false;
    };
  }, []);

  async function ask(usedKey: string, form: FormData) {
    const profile = readProfile(form);
    if (!profile.success) return problems.invalid;
    if (ideas.length >= MOST_IDEAS) return problems.full;
    if (grants.length === 0) return problems.grants;
    const answer = await match(usedKey, grants, profile.data, new Date());
    if (!answer.ok) return problemText(answer);
    const { suggestions, excluded, others } = answer.data;
    const ids = [...suggestions, ...excluded].map(({ grantId }) => grantId).concat(others);
    const id = crypto.randomUUID();
    const saved = saveIdea({
      id,
      createdAt: new Date().toISOString(),
      imported: false,
      profile: profile.data,
      result: answer.data,
      titles: Object.fromEntries(
        ids.map((one) => [one, grants.find((grant) => grant.id === one)?.title ?? one]),
      ),
    });
    if (!saved) return problems.storage;
    if (isHere.current) router.push(ideaHref(id), { scroll: false });
    return null;
  }

  const openId = params.get("idea");
  const open = ideas.find(({ id }) => id === openId);
  const inIdea = params.get("grant");
  let side: ReactNode;
  if (openId !== null && !open) {
    side = (
      <SideWindow id={openId} label="Idea details" closeHref={closeHref}>
        <h2 className="text-2xl">Idea not found</h2>
        <p className="mt-2 text-muted">Ideas are only in the browser in which they were written.</p>
      </SideWindow>
    );
  } else if (open && inIdea) {
    side = (
      <SideWindow
        id={open.id}
        label="Grant details"
        closeHref={closeHref}
        back={{ href: ideaHref(open.id), label: "Back to the idea" }}
        fullHref={`/grant/?id=${encodeURIComponent(inIdea)}`}
      >
        <GrantDetails
          id={inIdea}
          summary={grants.find(({ id }) => id === inIdea)}
          idea={open}
          inPanel
          now={now}
        />
      </SideWindow>
    );
  } else if (open) {
    side = (
      <SideWindow
        id={open.id}
        label="Idea details"
        closeHref={closeHref}
        fullHref={`/idea/?id=${open.id}`}
      >
        {list === null ? (
          <p role="status">Loading the grants…</p>
        ) : list === "failed" ? (
          <p role="alert">{problems.grants}</p>
        ) : (
          <IdeaDetails
            idea={open}
            grants={grants}
            inPanel
            grantHref={(grant) => `${ideaHref(open.id)}&grant=${grant}`}
            now={now}
          />
        )}
      </SideWindow>
    );
  }

  return (
    <Shell tab="match" side={side}>
      <div className="grid gap-x-12 pt-6 @5xl:grid-cols-[minmax(0,5fr)_minmax(0,3fr)]">
        <div className="contents @5xl:block">
          <div>
            <h1 className="giant max-w-[11ch]">Find EU money for your idea</h1>
            <p className="mt-6 max-w-[46ch] text-xl">
              Finish the sentence. The AI compares your idea with all current grants and shows those
              that fit, best first.
            </p>
          </div>
          <div className="mt-14 min-w-0 @max-5xl:order-last @max-5xl:mt-4">
            {start && !earlier && (
              <div className="sheet mb-10 max-w-[62ch] p-5">
                {suggested ? (
                  <p>
                    This idea was written by AI
                    {startGrant && ` for “${startGrant.title}”`}. Make it yours, and remove what is
                    not true of your company: the eligibility check takes it as your own words.{" "}
                    {startGrant && entryNote(startGrant, now)}
                  </p>
                ) : (
                  <>
                    <p>This idea is no longer there. Its grant can have newer ones.</p>
                    <Link href={`/?grant=${encodeURIComponent(start)}`} className="btn mt-2">
                      Open the grant
                    </Link>
                  </>
                )}
              </div>
            )}
            {/* Always there, so that a removed key does not empty it. */}
            <AiForm
              // Another idea to start from fills the fields anew.
              key={origin}
              question="match"
              name="match"
              label="Find grants"
              waitingText="Reading the grants… this can take a few minutes. Keep this page open."
              ask={ask}
              between={
                <div className="sheet my-10 max-w-[70ch] p-5 sm:p-8">
                  <KeyForm />
                  {key && (
                    <div className="mt-6">
                      <Allowance usageKey={key} both />
                    </div>
                  )}
                </div>
              }
            >
              <KeepDraft from={origin} />
              <div className="sentence max-w-[30ch]">
                We are{" "}
                <Choice
                  id="organisation"
                  label="Organisation type"
                  empty="who?"
                  options={Object.entries(said.organisation)}
                  value={old?.organisation}
                />{" "}
                from{" "}
                <Choice
                  id="country"
                  label="Country where it is registered"
                  empty="which country?"
                  options={countries}
                  value={old?.country}
                />
                , in the field of <SectorField value={old?.sector} />. What we have is{" "}
                <Choice
                  id="stage"
                  label="Stage"
                  empty="how far?"
                  options={Object.entries(said.stage)}
                  value={old?.stage}
                />
                , and we need{" "}
                <Choice
                  id="funding"
                  label="Funding needed"
                  empty="how much?"
                  options={Object.entries(said.funding)}
                  value={old?.funding}
                />
                .
              </div>
              <label htmlFor="description" className="sentence mt-12 block">
                The idea
              </label>
              <textarea
                id="description"
                name="description"
                required
                rows={6}
                maxLength={maxDescription}
                defaultValue={old?.description}
                placeholder="What it does, for whom, and what is new"
                aria-describedby="description-hint"
                className="ruled mt-3 block w-full max-w-[46ch] text-2xl text-link outline-none placeholder:text-muted focus-visible:[--line:var(--link)]"
              />
              <p id="description-hint" className="mt-4 max-w-[70ch] text-muted">
                Up to 1,000 characters. It also helps to say how old and how big the company is, and
                whether you have partners. What you write goes to Google, which may use it and let
                people read it. Leave out names, personal data and secrets. The answer is saved only
                in this browser.
              </p>
            </AiForm>
          </div>
        </div>
        <Coin
          grants={grants}
          view={coinView}
          now={now}
          className="h-72 w-full @5xl:sticky @5xl:top-4 @5xl:h-[min(88dvh,46rem)]"
        />
      </div>

      <section aria-labelledby="earlier" className="mt-24">
        <h2 id="earlier" className="giant">
          Your ideas
        </h2>
        <p className="mt-5 max-w-[60ch] text-lg">
          {ideas.length === 0
            ? "None yet. The ideas you match appear here, saved only in this browser."
            : "Saved only in this browser. Save them to a file to keep them, or to open them on another device."}
        </p>
        {ideas.length > 0 && (
          <Notes label="Your ideas">
            {ideas.map(({ id, createdAt, profile, result }) => {
              const count = result.suggestions.length;
              const [day, month] = formatDate(todayInBrussels(new Date(createdAt)), "short").split(" ");
              return (
                <Note
                  key={id}
                  id={id}
                  href={ideaHref(id)}
                  title={profile.sector}
                  selected={id === open?.id}
                  paper={paperFor[profile.funding]}
                  amount={count === 0 ? "None" : `${count}`}
                  amountNote={count === 1 ? "grant found" : count === 0 ? "of the grants fits" : "grants found"}
                  round={day!}
                  roundNote={month!}
                  serial={fundings[profile.funding].label}
                >
                  <span className="line-clamp-3">{profile.description}</span>
                </Note>
              );
            })}
          </Notes>
        )}
        <Backup hasIdeas={ideas.length > 0} />
      </section>
    </Shell>
  );
}
