export const metadata = {
  title: "Image Compress App",
  description: "Compress images in your browser",
};

import "./globals.css";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <div id="__app">{children}</div>
      </body>
    </html>
  );
}
