// "Share with friends": opens WhatsApp with a ready-made message and a link to
// this site. wa.me opens the WhatsApp app on phones and WhatsApp Web or the
// desktop app on computers; the user picks who to send it to.
const MESSAGE =
    "I've started tracking my spending with Expensely. Just type it, snap the bill or say it (even in Hinglish) and it sorts everything out. Try it free:";

export const shareLink = () => window.location.origin;

export const whatsappShareUrl = () => `https://wa.me/?text=${encodeURIComponent(`${MESSAGE} ${shareLink()}`)}`;
