/** An item on About: a name, then the rest of the line, which starts with its own separator. */
export interface Credit {
  name: string
  rest?: string
}

export interface Group {
  label: string
  items: readonly Credit[]
}

export const about = {
  bio: "I work on real-time graphics and machine learning. I also make art.",
  groups: [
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
        { name: "Johns Hopkins Intuitive Computing Lab" },
        { name: "Penn Medicine" },
        { name: "Wharton Directed Reading Program", rest: ", machine learning in asset pricing" },
      ],
    },
    {
      label: "Education",
      items: [
        { name: "University of Pennsylvania", rest: " — master’s in computer science" },
        { name: "University of Pennsylvania", rest: " — bachelor’s in computer graphics" },
      ],
    },
    {
      label: "Recognition",
      items: [
        { name: "Adobe Digital Edge Awards winner" },
        { name: "MIT Reality Hack winner", rest: ", Best Hardware Hack: Smart Sensing" },
        { name: "HackMIT prize winner", rest: ", InterSystems Challenge" },
        { name: "SNF Paideia Fellow" },
        { name: "SIGGRAPH SpaceTime Gallery", rest: ", exhibited" },
      ],
    },
    {
      label: "Leadership",
      items: [
        { name: "Women in Computer Science", rest: ", president" },
        { name: "Google Developer Group", rest: ", president" },
      ],
    },
    {
      label: "Teaching",
      items: [
        { name: "CIS 1951", rest: ", instructor" },
        { name: "CIS 5120 and CIS 5600", rest: ", teaching assistant" },
      ],
    },
  ] satisfies readonly Group[],
}
