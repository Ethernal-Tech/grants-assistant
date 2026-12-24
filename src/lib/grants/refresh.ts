const moment = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

/** In the visitor's own time. */
export const refreshedAt = (date: Date) => moment.format(date);
