import { createProductPageMetadata } from "@/lib/seo/metadata";

export const metadata = createProductPageMetadata({
  title: "Showroom",
  description: "Explore projects, websites, apps and creative work shared by the Ping World community.",
  path: "/showroom",
  keywords: ["showcase", "creative projects", "product gallery"],
});
export default function Showroom () {
    return (
        <div>
            <h1>Showroom</h1>
        </div>
    );
}