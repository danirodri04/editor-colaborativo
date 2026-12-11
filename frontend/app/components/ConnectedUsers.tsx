import type { ConnectedUser } from "../lib/user";

type ConnectedUsersProps = {
  users: ConnectedUser[];
};

// Muestra quién está en el documento: un punto con su color y su nombre.
export default function ConnectedUsers({ users }: ConnectedUsersProps) {
  if (users.length === 0) return null;

  return (
    <ul className="flex items-center gap-1.5" aria-label="Personas conectadas">
      {users.map((user) => (
        <li
          key={user.name}
          title={user.isMe ? `${user.name} (vos)` : user.name}
          className="flex items-center gap-1.5 rounded-full border bg-muted/50 px-2 py-1 text-xs"
        >
          <span className="size-2.5 rounded-full" style={{ backgroundColor: user.color }} />
          {/* En pantallas chicas solo se ven los puntos de color. */}
          <span className="hidden sm:inline">
            {user.name}
            {user.isMe && <span className="text-muted-foreground"> (vos)</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}
