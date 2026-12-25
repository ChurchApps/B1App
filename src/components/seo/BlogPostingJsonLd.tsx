import type { ConfigurationInterface } from "@/helpers/ConfigHelper";
import type { PostInterface } from "@/helpers/interfaces";
import { isoDate, jsonLdScript } from "./jsonLd";

interface Props { config: ConfigurationInterface; post: PostInterface; url: string; }

export function BlogPostingJsonLd({ config, post, url }: Props) {
  const church = config.church;
  if (!church?.name || !post?.title) return null;

  const logo = config.appearance?.logoLight || config.appearance?.logoDark;
  return jsonLdScript({
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.title,
    url,
    mainEntityOfPage: { "@type": "WebPage", "@id": url },
    publisher: {
      "@type": "Organization",
      name: church.name,
      logo: logo ? { "@type": "ImageObject", url: logo } : undefined
    },
    author: post.authorName ? { "@type": "Person", name: post.authorName } : undefined,
    description: post.excerpt || undefined,
    image: post.photoUrl || undefined,
    articleSection: post.category || undefined,
    keywords: post.tags || undefined,
    datePublished: isoDate(post.publishDate)
  });
}
