"use client";

import { useTheme } from "next-themes";
import { Toaster as Sonner, type ToasterProps } from "sonner";
import {
  CircleCheckIcon,
  InfoIcon,
  TriangleAlertIcon,
  OctagonXIcon,
  Loader2Icon,
} from "lucide-react";

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme();

  return (
    <Sonner
      position='top-center'
      offset='70px'
      theme={theme as ToasterProps["theme"]}
      richColors
      className='toaster group'
      icons={{
        success: <CircleCheckIcon className='size-4' />,
        info: <InfoIcon className='size-4' />,
        warning: <TriangleAlertIcon className='size-4' />,
        error: <OctagonXIcon className='size-4' />,
        loading: <Loader2Icon className='size-4 animate-spin' />,
      }}
      style={
        {
          "--normal-bg": "rgb(var(--popover))",
          "--normal-text": "rgb(var(--popover-foreground))",
          "--normal-border": "rgb(var(--border))",
          "--success-bg": "color-mix(in srgb, var(--g1) 9%, white)",
          "--success-text": "var(--g1)",
          "--success-border": "var(--mist)",
          "--error-bg": "color-mix(in srgb, var(--red) 8%, white)",
          "--error-text": "var(--red)",
          "--error-border": "color-mix(in srgb, var(--red) 24%, white)",
          "--warning-bg": "color-mix(in srgb, var(--gold) 13%, white)",
          "--warning-text": "var(--g3)",
          "--warning-border": "color-mix(in srgb, var(--gold) 32%, white)",
          "--info-bg": "color-mix(in srgb, var(--g1) 6%, white)",
          "--info-text": "var(--g2)",
          "--info-border": "var(--mist)",
          "--border-radius": "var(--radius)",
        } as React.CSSProperties
      }
      toastOptions={{
        classNames: {
          toast: "cn-toast",
        },
      }}
      {...props}
    />
  );
};

export { Toaster };
