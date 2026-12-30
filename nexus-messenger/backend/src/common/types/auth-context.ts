export interface AuthContext {
  userId: string;
  deviceId: string;
  sessionId: string;
  username: string;
}

export interface AccessTokenPayload {
  sub: string;
  did: string;
  sid: string;
  usr: string;
  typ: 'access';
}
