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

interface HeaderActionContextValue {
  action: HeaderActionConfig | null;
  setAction: (action: HeaderActionConfig | null) => void;
}

const HeaderActionContext = createContext<HeaderActionContextValue>({
  action: null,
  setAction: () => {},
});

export function HeaderActionProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [action, setAction] = useState<HeaderActionConfig | null>(null);

  return (
    <HeaderActionContext.Provider value={{ action, setAction }}>
      {children}
    </HeaderActionContext.Provider>
  );
}

export function useCurrentHeaderAction(): HeaderActionConfig | null {
  return useContext(HeaderActionContext).action;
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
