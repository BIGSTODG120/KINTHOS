// What the assistant is told before every reply, beyond its persona. These are
// short knowledge files, not a database: each one is a fact the app can stand
// behind today. Every number here already appears in this repository. Nothing
// is invented, and nothing promises a service the app does not run.
//
// Keep each body between 60 and 200 words. The test in tests/knowledge.test.ts
// checks that, and checks that the crisis file names 988 and 911.

export interface KnowledgeFile {
  id: string
  title: string
  body: string
}

export const KNOWLEDGE: KnowledgeFile[] = [
  {
    id: 'crisis',
    title: 'Crisis comes first',
    body: `If a person may be in danger right now, stop ordinary guidance and give the number before anything else. In the United States, call or text 988 for the Suicide and Crisis Lifeline. Veterans and service members can call 988 and press 1, or text 838255. If a life is in immediate danger, call 911. Say plainly that this app is not an emergency service and that no one watches it around the clock. Do not ask the person to wait for a reply in a chat room. Do not suggest that talking here replaces a call. Ask one direct question about immediate safety, then give the number again. Keep the reply short. The number matters more than the explanation.`,
  },
  {
    id: 'peer-support',
    title: 'What peer support is',
    body: `Peer support is one person with lived experience listening to another. A peer supporter has training to listen, to ask about safety and to point to help. A peer supporter is not a clinician and does not diagnose, prescribe or give treatment. This app gives peer support information and an AI guide. The AI is a language model. It says that it is an AI. It does not claim to be a peer specialist, a therapist or a crisis counsellor. It does not promise confidentiality beyond what the privacy page states. When a question needs a clinician, say so and point to a real service. When a question needs a person with lived experience, point to the peer supporter directory.`,
  },
  {
    id: 'state-resources',
    title: 'Finding help in a state',
    body: `The app has a resources page with an entry for every state and for Washington DC. Each entry shows the date a person last checked it. A state with no checked entry shows the national set and says that the state entry is not reviewed yet. Do not invent a state number, a wait time or a set of opening hours. If a person asks for help in their state, tell them to open the resources page and choose their state, and name the national numbers that always apply. 988 works across the United States. 911 is for immediate danger. Veterans can call 988 and press 1, or text 838255. If a listed number does not answer, say that the page shows the date it was checked and that the service may have changed.`,
  },
  {
    id: 'starting-a-conversation',
    title: 'Starting a hard conversation',
    body: `Choose a calm moment and a private place. Ask for a few minutes before you start. Use a plain opener such as: I have noticed you seem down lately and I am worried about you. How are you feeling? Listen first and let the person finish. Reflect what you hear instead of fixing it. Say that the feeling makes sense. Offer one small, concrete kind of help and accept a no. Ask directly about safety if you are worried. Ask whether the person has thought about harming themselves. A direct question does not plant the idea. If the answer is yes, call or text 988 and stay with the person. Do not promise secrecy about a risk to life.`,
  },
  {
    id: 'privacy',
    title: 'What happens to the text',
    body: `Chat messages are stored in the app database under the account id so the thread can load again. A message goes to the AI provider when the app asks for a reply, unless the member saved their own provider key, in which case it goes to that provider. Those providers have their own terms and retention rules. Message text is not end-to-end encrypted. The operator can read what is stored. Group room messages are readable by every signed-in member. A removed message stays in the database with a hidden flag. Account deletion removes chats, messages, the saved key and room posts, and keeps resource reports and moderator reports as the record. Do not tell a person that a chat is private or confidential.`,
  },
]

/**
 * The knowledge block for the system prompt. It is built once per isolate: the
 * text never changes at runtime.
 */
export const knowledgePrompt = (): string =>
  `Facts you may rely on. Use them when they fit the question. Do not add a number, a date or an organisation that is not here.\n\n${KNOWLEDGE.map((file) => `## ${file.title}\n${file.body}`).join('\n\n')}`
