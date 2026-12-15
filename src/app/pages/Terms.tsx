import { LegalPage, Section } from '../components/Legal'

export function Terms() {
  return (
    <LegalPage
      title="Terms"
      summary="The rules for using KINTHOS, and the limits of what it can do. KINTHOS is operated by NYTHIS OBSIDIAN AI INC."
    >
      <Section title="Who may use this app">
        <p>KINTHOS is for adults in the United States, 18 and older. By using it you agree to these terms. If you do not agree, do not use the app.</p>
      </Section>

      <Section title="This is not medical care and not an emergency service">
        <p>
          KINTHOS offers peer support information and an AI guide. It is not therapy, diagnosis, medical advice or crisis care. No clinician relationship is created. No one watches the app around the clock.
        </p>
        <p>If a life is in immediate danger, call 911. For the Suicide and Crisis Lifeline, call or text 988. Veterans can call 988 and press 1, or text 838255.</p>
      </Section>

      <Section title="The AI guide">
        <p>
          The assistant is a language model. It can be wrong, out of date or unclear. Check anything important against the official source or a person you trust. Do not rely on it for a medical, legal or financial decision.
        </p>
        <p>Each member has a daily reply limit of 50 replies. A reply you stop still counts, because the request was already sent. The app may refuse a request when the limit is reached or when the API is unavailable.</p>
      </Section>

      <Section title="Your account">
        <p>
          You sign in with a FreeBuff account and are responsible for that account and for what it posts. Do not share access. Do not use another person's name to mislead anyone in a room.
        </p>
        <p>
          You can set a display name in Settings. It is shown on rooms you open and on messages you post. Rooms and messages keep the name they were made with. The sign-in account is not changed. You can reset it to your sign-in name at any time. A display name needs a letter or number and may not use staff words such as admin or moderator.
        </p>
        <p>
          Settings can export your data as a JSON file. The file holds your display name, your sign-in name and email, today's reply count, your conversations and messages, the rooms you opened and the room messages you wrote. It does not hold your saved API key.
        </p>
        <p>
          Settings can delete all of your chats, or all of your account data. Account deletion removes your conversations, messages, saved provider key and room posts. It deletes the rooms you opened that are empty and closes the ones other people wrote in. Reports stay as the record, because they document a problem and hold their own copy of the text.
        </p>
      </Section>

      <Section title="What you may not do">
        <p>
          Do not threaten or harass anyone. Do not post private information about another person. Do not impersonate a clinician, a crisis service or another member. Do not use the app for spam, sales, scams or illegal activity. Do not try to break, overload, scrape or work around the limits of the service.
        </p>
        <p>The operator may remove a message, close a room or end access when this section is broken.</p>
      </Section>

      <Section title="Group rooms">
        <p>
          Group room messages are visible to every signed-in member. What other members write is theirs, not the operator's, and it may be wrong. A moderator can remove a message or close a room. Removing a message does not remove the record held for moderation.
        </p>
        <p>Do not treat a room as private. The app does not promise confidentiality for anything posted there.</p>
      </Section>

      <Section title="The peer supporter directory">
        <p>
          A listing means that an administrator checked the credential shown and that the person agreed to be listed. It is not an endorsement and not a guarantee of care. Contact between you and a listed person is between the two of you, and their own terms may apply.
        </p>
      </Section>

      <Section title="Resources">
        <p>
          Every resource shows the date a person last checked it. A number or a set of hours can change after that date. Call the service or open its official page before you rely on it. The app does not run any listed service and is not endorsed by any agency it names.
        </p>
        <p>
          The report form on the resources page keeps a one-way hash of the sender's IP address, used only to count reports in a 24 hour window and stop repeat reports. It never stores the raw address and it does not ask for an account.
        </p>
      </Section>

      <Section title="Availability">
        <p>The app is provided as it is, with no uptime guarantee and no promise that a feature stays the same. It is in build and may change without notice.</p>
      </Section>

      <Section title="Liability">
        <p>
          To the extent the law allows, the operator is not liable for indirect or consequential loss that comes from using the app or from relying on what a member or the AI wrote. Nothing here limits a right that the law does not allow to be limited.
        </p>
      </Section>

      <Section title="Content and license">
        <p>
          The source code of KINTHOS is licensed under AGPL-3.0-only. The full license text is in the LICENSE file in the source repository. Under that license, anyone who runs a modified copy on a network must offer the source of their version to the people who use it, and keeps the same license obligations.
        </p>
        <p>
          The KINTHOS name, the artwork and the text of this deployment belong to NYTHIS OBSIDIAN AI INC. They are not covered by the AGPL license. Another person may reuse the code under the AGPL terms, but not the KINTHOS brand or artwork. Peer support specialists can run this code under a different name for licensed specialists, as long as they follow the AGPL terms and do not use the KINTHOS brand.
        </p>
      </Section>

      <Section title="Governing law">
        <p>These terms are governed by the law of the state where NYTHIS OBSIDIAN AI INC is registered.</p>
      </Section>

      <Section title="Changes and contact">
        <p>When these terms change, the date at the top changes. Questions about this deployment go to its operator, NYTHIS OBSIDIAN AI INC.</p>
      </Section>

      <Section title="What changed">
        <p>This page now says the code is licensed under AGPL-3.0-only, and that the KINTHOS name and artwork stay with NYTHIS OBSIDIAN AI INC.</p>
        <p>This page now names the JSON data export in Settings and the hashed IP address used to count resource reports in a 24 hour window.</p>
        <p>This page now says a member can set a display name in Settings and that rooms keep the name they were made with.</p>
        <p>The date at the top changes when the text changes.</p>
      </Section>
    </LegalPage>
  )
}
