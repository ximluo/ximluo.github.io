/** An item on About: a name in full ink, then the rest of the line, which starts with its own separator. */
export interface Credit {
  name: string
  rest: string
}

export interface Group {
  label: string
  items: readonly Credit[]
}

export const about = {
  bio: "I build GPU rendering and machine learning systems. I am also a trained artist, working in ink, scratchboard, woodburn engraving and charcoal.",
  /* Two columns on desktop and tablet, read left column first. */
  columns: [
    [
      {
        label: "Experience",
        items: [
          { name: "Apple", rest: ", software engineering intern" },
          { name: "Apollo Global Management", rest: ", software engineering intern" },
          { name: "Kyanon Digital", rest: ", machine learning intern" },
        ],
      },
      {
        label: "Research",
        items: [
          {
            name: "Johns Hopkins Intuitive Computing Lab",
            rest: ", generative AI for visual storytelling",
          },
          { name: "Wharton Directed Reading Program", rest: ", machine learning in asset pricing" },
        ],
      },
      {
        label: "Education",
        items: [
          {
            name: "University of Pennsylvania",
            rest: " — computer graphics, master’s in computer science",
          },
        ],
      },
    ],
    [
      {
        label: "Recognition",
        items: [
          { name: "Adobe Digital Edge Awards", rest: ", Standout Prize" },
          { name: "MIT Reality Hack", rest: ", Best Hardware Hack and Best Use of OpenBCI" },
          { name: "HackMIT", rest: ", InterSystems Challenge winner" },
          { name: "SNF Paideia Fellowship", rest: ", 1 of 26" },
          { name: "SIGGRAPH SpaceTime Gallery", rest: ", exhibited" },
        ],
      },
      {
        label: "Leadership",
        items: [
          { name: "Women in Computer Science", rest: ", president (ESAC Club of the Year)" },
          { name: "Google Developer Group", rest: ", president" },
        ],
      },
      {
        label: "Teaching",
        items: [
          { name: "iOS programming", rest: ", instructor" },
          { name: "Computer graphics and HCI", rest: ", teaching assistant" },
        ],
      },
    ],
  ] satisfies readonly (readonly Group[])[],
}
