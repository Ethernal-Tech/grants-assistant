import { z } from "zod";

/** Every search value is an array of strings, and any of them may be missing. */
const values = z.array(z.string()).default([]);

export const searchPageSchema = z.object({
  totalResults: z.number(),
  results: z.array(z.unknown()),
});

/** Only what tells rows apart, so that a row broken elsewhere can still be named. */
export const identitySchema = z.object({
  reference: z.string().catch(""),
  metadata: z.object({
    type: values.catch([]),
    identifier: values.catch([]),
    callccm2Id: values.catch([]),
    callIdentifier: values.catch([]),
    esDA_IngestDate: values.catch([]),
  }),
});

export const rowSchema = z.object({
  metadata: z.object({
    identifier: values,
    title: values,
    caName: values,
    callTitle: values,
    frameworkProgramme: values,
    typesOfAction: values,
    keywords: values,
    status: values,
    startDate: values,
    deadlineDate: values,
    deadlineModel: values,
    budget: values,
    currency: values,
    publicationDocuments: values,
    description: values,
    furtherInformation: values,
    beneficiaryAdministration: values,
    destinationDetails: values,
  }),
});

/** The portal's file with all of its calls. Only what a search row says too. */
export const fileSchema = z.object({
  fundingData: z.object({ GrantTenderObj: z.array(z.unknown()) }),
});

/** Tells the calls for grants from the tenders and from the closed ones. */
export const fileKindSchema = z.object({
  type: z.number(),
  status: z.object({ id: z.number() }),
});

const label = z.object({ description: z.string() });

/** Milliseconds, in the range that a date can have. */
const time = z.number().min(-8.64e15).max(8.64e15);

export const fileCallSchema = z.object({
  identifier: z.string(),
  title: z.string(),
  callIdentifier: z.string().nullish(),
  callTitle: z.string().nullish(),
  frameworkProgramme: z.object({ id: z.number() }).nullish(),
  topicActions: z.array(label).nullish(),
  keywords: z.array(z.string()).nullish(),
  status: z.object({ id: z.number() }),
  plannedOpeningDateLong: time.nullish(),
  deadlineDatesLong: z.array(time).nullish(),
});

export const documentsSchema = z.array(z.object({ nameDoc: z.string().nullish(), docUrl: z.string() }));

const amount = z.coerce.number().nullish();

export const detailSchema = z.object({
  TopicDetails: z.object({
    description: z.string().nullish(),
    conditions: z.string().nullish(),
    budgetOverviewJSONItem: z
      .object({
        budgetTopicActionMap: z
          .record(
            z.string(),
            z.array(
              z.object({
                action: z.string(),
                deadlineModel: z.string().nullish(),
                budgetYearMap: z.record(z.string(), z.coerce.number()).nullish(),
                expectedGrants: amount,
                minContribution: amount,
                maxContribution: amount,
              }),
            ),
          )
          .nullish(),
      })
      .nullish(),
  }),
});
