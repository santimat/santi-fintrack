"use client";

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";

export interface HeaderActionConfig {
  label: string;
  onClick: () => void;
}

export interface HeaderBackConfig {
  href: string;
  label: string;
}

interface HeaderActionContextValue {
  action: HeaderActionConfig | null;
  setAction: (action: HeaderActionConfig | null) => void;
  back: HeaderBackConfig | null;
  setBack: (back: HeaderBackConfig | null) => void;
}

const HeaderActionContext = createContext<HeaderActionContextValue>({
  action: null,
  setAction: () => {},
  back: null,
  setBack: () => {},
});

export function HeaderActionProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [action, setAction] = useState<HeaderActionConfig | null>(null);
  const [back, setBack] = useState<HeaderBackConfig | null>(null);

  return (
    <HeaderActionContext.Provider value={{ action, setAction, back, setBack }}>
      {children}
    </HeaderActionContext.Provider>
  );
}

export function useCurrentHeaderAction(): HeaderActionConfig | null {
  return useContext(HeaderActionContext).action;
}

export function useCurrentHeaderBack(): HeaderBackConfig | null {
  return useContext(HeaderActionContext).back;
}

export function useHeaderAction(action: HeaderActionConfig | null) {
  const { setAction } = useContext(HeaderActionContext);
  const onClickRef = useRef(action?.onClick);

  useEffect(() => {
    onClickRef.current = action?.onClick;
  });

  const label = action?.label ?? null;

  useEffect(() => {
    if (!label) {
      setAction(null);
      return;
    }

    setAction({
      label,
      onClick: () => onClickRef.current?.(),
    });

    return () => setAction(null);
  }, [label, setAction]);
}

export function useHeaderBack(back: HeaderBackConfig | null) {
  const { setBack } = useContext(HeaderActionContext);
  const href = back?.href ?? null;
  const label = back?.label ?? null;

  useEffect(() => {
    if (!href || !label) {
      setBack(null);
      return;
    }

    setBack({ href, label });
    return () => setBack(null);
  }, [href, label, setBack]);
}
