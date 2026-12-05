import React, { useEffect } from "react";

import Header, { HeaderTitle, HomeLink } from "@/ui/Header";
import TextLink from "@/ui/TextLink";
import { homeLink } from "@/services/navigation/links";
import { CONTACT_EMAIL } from "@/config/contactEmail";
import { PRIVACY_NAME } from "@/config/pageTitle";
import { tabTitle } from "@/store/scene/sceneTitle";
import * as styles from "./PrivacyPage.module.css";

const PrivacyPage: React.FC = () => {
  useEffect(() => {
    document.title = tabTitle(PRIVACY_NAME);
  }, []);
  return (
    <>
      <Header
        brand={<HomeLink {...homeLink} />}
        title={<HeaderTitle>{PRIVACY_NAME}</HeaderTitle>}
        nav={<TextLink {...homeLink}>Back to Math3d</TextLink>}
      />
      <main className={styles.content}>
        <p>
          Math3d is a free, non-commercial project run by Chris Chudzicki. This
          page explains what Math3d collects and why.
        </p>

        <h2>Using Math3d</h2>
        <p>
          No account is needed. Your browser keeps unsaved scenes and your
          display settings on your device; they aren&rsquo;t sent anywhere.
        </p>

        <h2>Saved scenes</h2>
        <p>
          Scenes you save are stored on Math3d&rsquo;s server, and anyone with
          the link can view them. Don&rsquo;t put personal information in a
          scene.
        </p>

        <h2>Signing in</h2>
        <p>
          Sign-in uses your Google account. Math3d receives and stores your
          email address and Google account ID, only to connect your saved scenes
          to you. It never emails you.
        </p>

        <h2>Deleting your account</h2>
        <p>
          Menu → Delete Account removes your account and email address. Scenes
          you saved stay published at their links unless you delete them first
          from My Scenes.
        </p>

        <h2>Analytics</h2>
        <p>Math3d counts visits to learn how it&rsquo;s used:</p>
        <ul>
          <li>
            <em>Cloudflare Web Analytics</em> sets no cookies and doesn&rsquo;t
            track individual visitors.
          </li>
          <li>
            <em>Google Analytics</em> records pages visited, the referring site,
            approximate location and device type. Outside the EU/EEA, the UK,
            Gibraltar and Switzerland, it sets cookies to recognize returning
            visitors. Inside those regions, it sets no cookies.
          </li>
        </ul>
        <p>
          Analytics data isn&rsquo;t used for advertising, and Math3d never
          sells data.
        </p>

        <h2>Errors and performance</h2>
        <p>
          Sentry, an error-monitoring service, receives reports of errors and of
          how quickly pages load: what failed, the page&rsquo;s address, your
          browser and the app version. It is set up not to collect your IP
          address or account details.
        </p>

        <h2>Cookies</h2>
        <p>
          Math3d uses cookies to keep you signed in and to protect your account.
          Google Analytics cookies are described above.
        </p>

        <h2>Questions</h2>
        <p>
          Email{" "}
          <TextLink href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</TextLink>.
        </p>

        <p className={styles.updated}>Last updated December 5, 2026.</p>
      </main>
    </>
  );
};

export default PrivacyPage;
