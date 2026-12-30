import "@fontsource-variable/dm-sans";
import "@fontsource-variable/fredoka";
import "./style.css";
import "./night.css";
import "./pets.css";
export const metadata = {
  title: "Lyglush | Sala de inglês",
  description:
    "Aprenda inglês do zero em uma sala com slides, exercícios e chat.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
