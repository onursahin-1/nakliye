import { HANDSHAKE, PING, hubUrl, parseFrame } from '../protocol';

const RS = '\u001e';
const frame = (...messages: object[]) => messages.map((message) => JSON.stringify(message) + RS).join('');

describe('SignalR JSON protocol', () => {
  it('sends the json handshake and pings ending with the record separator', () => {
    expect(HANDSHAKE).toBe(`{"protocol":"json","version":1}${RS}`);
    expect(PING).toBe(`{"type":6}${RS}`);
  });

  it('reads the handshake answer and a signal that arrives in the same frame', () => {
    const result = parseFrame(frame({}, { type: 1, target: 'olay', arguments: [{ kind: 'notification', jobId: null }] }), true);

    expect(result.handshake).toBe('ok');
    expect(result.signals).toEqual([{ kind: 'notification', jobId: null }]);
    expect(result.close).toBe(false);
  });

  it('reports a rejected handshake', () => {
    expect(parseFrame(frame({ error: 'Requested protocol is not available.' }), true).handshake).toBe('error');
  });

  it('keeps message signals with their job, ignores pings and unknown targets or kinds', () => {
    const result = parseFrame(
      frame(
        { type: 6 },
        { type: 1, target: 'olay', arguments: [{ kind: 'message', jobId: 'job-1' }] },
        { type: 1, target: 'other', arguments: [{ kind: 'message', jobId: 'job-2' }] },
        { type: 1, target: 'olay', arguments: [{ kind: 'secret', body: 'x' }] },
      ),
      false,
    );

    expect(result.handshake).toBeNull();
    expect(result.signals).toEqual([{ kind: 'message', jobId: 'job-1' }]);
  });

  it('asks to reconnect when the server closes and skips broken parts', () => {
    const result = parseFrame(`not json${RS}${frame({ type: 7, allowReconnect: true })}`, false);

    expect(result.close).toBe(true);
    expect(result.signals).toEqual([]);
  });

  it('turns the api address into the websocket hub address with the token', () => {
    expect(hubUrl('http://192.168.1.20:8080/', 'a b')).toBe('ws://192.168.1.20:8080/hubs/olaylar?access_token=a%20b');
    expect(hubUrl('https://api.example.com//', 't')).toBe('wss://api.example.com/hubs/olaylar?access_token=t');
  });
});
