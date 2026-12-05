import { Avatar, type AvatarProps } from '@/ui/kit';

import { useGroupFaces } from './data';

/** Avatar for a student or group: a group (`seed` = its id) shows its members' faces. */
export function OwnerAvatar(props: AvatarProps) {
  return props.group ? <GroupAvatar {...props} /> : <Avatar {...props} />;
}

function GroupAvatar(props: AvatarProps) {
  return <Avatar {...props} members={useGroupFaces(props.seed ?? '')} />;
}
