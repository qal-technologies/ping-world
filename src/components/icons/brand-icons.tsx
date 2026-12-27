import type { SVGProps } from 'react';
import {
  siFacebook,
  siInstagram,
  siLinkedin,
  siX,
  siYoutube,
  type SimpleIcon,
} from 'simple-icons';

type BrandIconProps = SVGProps<SVGSVGElement> & {
  icon: SimpleIcon;
};

/**
 * Render a single imported Simple Icon as an inline SVG.
 * Brand marks are separate from the general-purpose Lucide interface icon set.
 */
function BrandIcon({ icon, width = 24, height = 24, ...props }: BrandIconProps) {
  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden={props['aria-label'] ? undefined : true}
      {...props}
    >
      <path d={icon.path} />
    </svg>
  );
}

export const FacebookIcon = (props: SVGProps<SVGSVGElement>) => (
  <BrandIcon icon={siFacebook} {...props} />
);
export const InstagramIcon = (props: SVGProps<SVGSVGElement>) => (
  <BrandIcon icon={siInstagram} {...props} />
);
export const LinkedInIcon = (props: SVGProps<SVGSVGElement>) => (
  <BrandIcon icon={siLinkedin} {...props} />
);
export const XBrandIcon = (props: SVGProps<SVGSVGElement>) => (
  <BrandIcon icon={siX} {...props} />
);
export const YouTubeIcon = (props: SVGProps<SVGSVGElement>) => (
  <BrandIcon icon={siYoutube} {...props} />
);
