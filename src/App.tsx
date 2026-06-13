import { useEffect, useState } from "react";
import { Home } from "./components/Home";
import { Room } from "./components/Room";
import { roomFromPath, roomPath } from "./lib/util";
import { initPrefs } from "./lib/prefs";

export default function App() {
  const [room, setRoom] = useState<string | null>(() => roomFromPath());

  useEffect(() => {
    initPrefs();
  }, []);

  useEffect(() => {
    const onPop = () => setRoom(roomFromPath());
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const goRoom = (code: string) => {
    history.pushState({}, "", roomPath(code));
    setRoom(code);
  };
  const goHome = () => {
    history.pushState({}, "", "/");
    setRoom(null);
  };

  return room ? <Room code={room} onLeave={goHome} /> : <Home onJoin={goRoom} />;
}
