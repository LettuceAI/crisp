import { useState } from "react";
import { MessageCircle, Theater } from "lucide-react";
import { ListChoiceGroup, ListChoiceRow } from "@lettuceai/crisp";

export default function ListChoiceExample() {
  const [style, setStyle] = useState("roleplay");
  return (
    <ListChoiceGroup label="Style" className="w-full max-w-md">
      <ListChoiceRow selected={style === "roleplay"} onClick={() => setStyle("roleplay")} icon={<Theater size={18} />} title="Roleplay" description="Writes in character, with a bit of narration." />
      <ListChoiceRow selected={style === "chat"} onClick={() => setStyle("chat")} icon={<MessageCircle size={18} />} title="Conversational" description="Writes plain dialogue." />
    </ListChoiceGroup>
  );
}
