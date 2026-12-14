import React from 'react';
import { useWindowDimensions, View } from 'react-native';
import { SvgXml } from 'react-native-svg';

const logoXml = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 64" fill="none">
  <path d="M7 17c9-3 17-1 25 4v33c-8-5-16-7-25-4V17Z" fill="#E6F0EB" stroke="#2D5A47" stroke-linejoin="round" stroke-width="2"/>
  <path d="M32 21c7-5 14-7 21-4v33c-7-3-14-1-21 4V21Z" fill="#FCE9E1" stroke="#C2593F" stroke-linejoin="round" stroke-width="2"/>
  <path d="M13 26h13m-13 6h12m-12 6h13m13-11h8m-8 6h8m-8 6h7" stroke="#46765F" stroke-linecap="round" stroke-width="1.5"/>
  <path d="M32 21v29m21-25 7-6m-7 6 8 6m-8-6 1 12" stroke="#C2593F" stroke-linecap="round" stroke-width="1.5"/>
  <circle cx="61" cy="19" r="3" fill="#E78C62"/>
  <circle cx="62" cy="31" r="2.5" fill="#2D5A47"/>
  <circle cx="54" cy="43" r="2.5" fill="#E78C62"/>
  <text x="71" y="37" fill="#2D5A47" font-family="Georgia,serif" font-size="29" font-weight="700" letter-spacing="-.8">EdAI</text>
  <text x="73" y="52" fill="#C2593F" font-family="Arial,sans-serif" font-size="10" font-weight="700" letter-spacing="1">RAG · GROUNDED LEARNING</text>
</svg>`;

const darkLogoXml = logoXml
  .replace('<circle cx="62" cy="31" r="2.5" fill="#2D5A47"/>', '<circle cx="62" cy="31" r="2.5" fill="#E6F0EB"/>')
  .replace('x="71" y="37" fill="#2D5A47"', 'x="71" y="37" fill="#E6F0EB"')
  .replace('x="73" y="52" fill="#C2593F"', 'x="73" y="52" fill="#FDBA9A"');

interface EdAIBrandLogoProps {
  width?: number;
  isDark?: boolean;
}

export function EdAIBrandLogo({ width = 200, isDark = false }: EdAIBrandLogoProps) {
  const { width: viewportWidth } = useWindowDimensions();
  const logoWidth = Math.min(width, Math.max(0, viewportWidth - 64));
  const height = logoWidth * (64 / 280);

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel="EdAI"
      style={{ width: logoWidth, height }}
    >
      <SvgXml xml={isDark ? darkLogoXml : logoXml} width={logoWidth} height={height} />
    </View>
  );
}
