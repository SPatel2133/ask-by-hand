// Tax terms and the plain ways people sign them. The first three come from the IRS's own videos for ASL
// interpreters: sign "refund" as getting money back from the government, "deduct" as subtracting, and
// "claim" as putting something down on paper. The rest follow the same idea.
const SAME = [
  [/\b(money back|get back (my |the )?money|pay(s|ing)? me back|give(s)? (me )?back|money return(ed)?)\b/, "refund"],
  [/\b(subtract|take (it )?off|lower my (tax|taxes|income))\b/, "deduct deduction"],
  [/\b(put (it |them |him |her |my \w+ )?down|write (it |them )?down)\b/, "claim"],
  [/\b(husband|wife)\b/, "spouse married"],
  [/\b(boss|my job|my company)\b/, "employer"],
  [/\b(more time|extra time|too late|not ready)\b/, "extension"],
  [/\b(videophone|vp|vrs|relay)\b/, "video relay service"],
  [/\b(fake|trick(s|ed|ing)?|cheat(s|ed|ing)?|thief|thieves|steal(s|ing)?|stole|gift cards?)\b/, "scam"],
  [/\b(every month|monthly|little by little|pay (it )?slowly|can(no|')t (afford|pay))\b/, "payment plan owe"],
  [/\b(made a mistake|mistake|fix my|change my (tax )?return|wrong on my)\b/, "amend error"],
  [/\b(uber|lyft|doordash|side job|airbnb)\b/, "sharing economy gig self-employed"],
  [/\b(kids?|son|daughter|baby)\b/, "child"],
  [/\b(daycare|day care|babysit(ter|ting)?|nanny)\b/, "child care"],
  [/\b(college|university|school)\b/, "education tuition"],
];

export function plain(text) {
  const low = text.toLowerCase().replaceAll("’", "'");
  const extra = SAME.filter(([said]) => said.test(low)).map(([, term]) => term);
  return extra.length ? `${text} ${extra.join(" ")}` : text;
}
