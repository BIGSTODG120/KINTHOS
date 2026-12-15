import { LegalPage, Section } from '../components/Legal'

// Written from the code, not from a template. Every claim below matches a
// table or a route in this repository. KINTHOS is operated by NYTHIS OBSIDIAN
// AI INC.
export function Privacy() {
  return (
    <LegalPage
      title="Privacy"
      summary="What KINTHOS stores, who can see it, how to take a copy and how to remove it. KINTHOS is operated by NYTHIS OBSIDIAN AI INC."
    >
      <Section title="What is stored when you sign in">
        <p>
          Sign in with FreeBuff gives the app an account id, plus the name, email address and picture that account provides. The app keeps the account id and the date you first arrived. It has no password of its own.
        </p>
        <p>On a local development machine the app uses one fixed development user and no account data.</p>
      </Section>

      <Section title="Your conversations">
        <p>
          Every chat is stored in the app database under your account id. The text of each message is kept so the thread can load again, and the reply count for the day is used for the daily limit.
        </p>
        <p>A reply you stop still counts toward the daily limit, because the request was already sent. A stopped reply is stored with an interrupted mark and no text, so it never shows in a conversation.</p>
        <p>Settings has a Delete all chats button. It removes every conversation and message for your account and cannot be undone.</p>
      </Section>

      <Section title="Taking a copy of your data">
        <p>
          Settings has an Export your data button. It downloads one JSON file with your display name, your sign-in name and email, your account id, today's reply count, your conversations and their messages, the rooms you opened and the room messages you wrote. It does not include other members' messages and it does not include your saved API key.
        </p>
        <p>The file is built on the server when you ask for it and is not stored anywhere. Only you receive it.</p>
      </Section>

      <Section title="Group rooms">
        <p>
          Messages in a group room are readable by every signed-in member, and your display name is shown with each one. You can set that display name in Settings and reset it to your sign-in name at any time. It does not change your sign-in account. Rooms and messages keep the name that was shown when they were written. Do not post anything you would not say in a room full of people.
        </p>
        <p>You can remove your own message at any time. A moderator can remove any message. A removed message stays in the database with a hidden flag so the record is kept, and it stops being readable.</p>
      </Section>

      <Section title="Reports">
        <p>
          Anyone can report a wrong resource without an account. A report stores the entry, the reason, what you typed and the time. It does not store an account id.
        </p>
        <p>
          The same report also stores a one-way hash of the sender's IP address. The hash is used only to count reports in a 24 hour window, so one sender cannot fill the queue. The raw IP address is never stored.
        </p>
        <p>
          A report about a room message stores the message, the author display name, a copy of the text, the reason and the time, together with your account id. The copy stays after the message is taken down, so a moderator can see what was flagged.
        </p>
      </Section>

      <Section title="The peer supporter directory">
        <p>
          The directory is public. Each listed person agreed to be listed and gave the contact method shown on the page. Only an administrator can add or remove a person. Nothing about you is added to that page.
        </p>
      </Section>

      <Section title="Your API key">
        <p>
          If you add your own provider key in Settings, it is sent from your browser over HTTPS, checked once with that provider, then encrypted with AES-GCM before it is stored. The encryption key comes from the server secret KEY_ENCRYPTION_SECRET and the ciphertext is tied to your account and that provider, so a copied row from another account will not decrypt. The key is decrypted on the server only to call your provider for your replies. It is not written to logs and never sent back to the browser. Only the last four characters are shown. Removing the key deletes the stored value, and account deletion removes it too.
        </p>
      </Section>

      <Section title="What this app does not do">
        <p>There is no analytics service, no advertising tracker, no session recording and no marketing email list. Nothing is sold. The repository contains no third-party script for these purposes.</p>
        <p>The only cookie comes from Sign in with FreeBuff, and its purpose is to keep you signed in.</p>
      </Section>

      <Section title="Who else sees the text">
        <p>
          A chat message goes to the AI provider the app uses when it asks for a reply. That is the FreeBuff API, or Groq when the owner sets it as the provider. If you saved your own provider key, the message goes to that provider instead. Those services have their own terms and retention rules. Read them before you send anything sensitive.
        </p>
        <p>Crisis lines are reached by a phone call you make. The app sends them nothing.</p>
      </Section>

      <Section title="Removing your data">
        <p>Settings has a Delete account data button. It removes every conversation, message, stored API key and room post. It deletes the rooms you opened that are empty and closes the ones other people wrote in. Resource reports and moderator reports stay as the record, because they document a problem and hold their own copy of the text. Signing in again starts an empty account.</p>
        <p>This deployment is operated by NYTHIS OBSIDIAN AI INC. The app has no contact form, so requests about this deployment go to its operator.</p>
      </Section>

      <Section title="Age">
        <p>This app is for adults, 18 and older. It is not directed at children and does not knowingly store data about them.</p>
      </Section>

      <Section title="Security, stated plainly">
        <p>
          Message text is not end-to-end encrypted. The database belongs to the hosting provider, and the operator can read what is stored. The app does not claim HIPAA compliance and is not a covered entity.
        </p>
      </Section>

      <Section title="Owner and license">
        <p>
          KINTHOS is a product of NYTHIS OBSIDIAN AI INC, which owns the name and the artwork. The source code is licensed under AGPL-3.0-only. The license text is in the LICENSE file in the source repository.
        </p>
      </Section>

      <Section title="Changes">
        <p>When this page changes, the date at the top changes with it. This text describes the code in this repository on that date.</p>
      </Section>

      <Section title="What changed">
        <p>This page now names the Export your data button in Settings and what the JSON file holds.</p>
        <p>This page now describes how a member API key is encrypted and tied to the member and provider.</p>
        <p>This page now says a member can set the display name shown in rooms in Settings, and that rooms and messages keep the name they were made with.</p>
        <p>This page now says the resource report form keeps a one-way hash of the sender's IP address, used only to count reports in a 24 hour window, and never the raw address.</p>
        <p>This page now names NYTHIS OBSIDIAN AI INC as the operator and the AGPL-3.0-only license of the code.</p>
      </Section>
    </LegalPage>
  )
}
