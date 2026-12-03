import { Track } from "../../../defs";

interface MusicBrainzRelease {
  id?: string;
  title?: string;
}

interface MusicBrainzRecording {
  title?: string;
  releases?: MusicBrainzRelease[];
  recordings?: MusicBrainzRecording[];
}

const MBID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const artworkCache = new Map<string, Promise<string | null>>();

function validMbid(value?: string): value is string {
    return Boolean(value && MBID_PATTERN.test(value));
}

function usableImageUrl(value?: string | null): value is string {
    if (!value) return false;

    try {
        const url = new URL(value);
        if (url.protocol !== "https:" && url.protocol !== "http:") return false;
        if (url.hostname === "coverartarchive.org") {
            return /^\/release\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/front(?:-[0-9]+)?$/i.test(
                url.pathname,
            );
        }
        return true;
    } catch {
        return false;
    }
}

function coverArtUrl(releaseMbid: string): string {
    return `https://coverartarchive.org/release/${releaseMbid}/front-500`;
}

async function fetchMusicBrainzRecording(url: string): Promise<MusicBrainzRecording> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
        const response = await fetch(url, {
            headers: { Accept: "application/json" },
            signal: controller.signal,
        });
        if (!response.ok) {
            throw new Error(`MusicBrainz returned HTTP ${response.status}`);
        }
        return response.json();
    } finally {
        clearTimeout(timeout);
    }
}

function escapeSearchTerm(value: string): string {
    return value.replace(/\\/g, "\\\\").replace(/"/g, "\\\"");
}

function selectRelease(
    releases: MusicBrainzRelease[],
    album: string,
): string | null {
    const validReleases = releases.filter((release) => validMbid(release.id));
    if (album.trim()) {
        const normalizedAlbum = album.trim().toLowerCase();
        return (
            validReleases.find(
                (release) =>
                    release.title?.trim().toLowerCase() === normalizedAlbum,
            )?.id ?? null
        );
    }
    return validReleases[0]?.id ?? null;
}

async function findReleaseMbid(track: Track): Promise<string | null> {
    if (validMbid(track.releaseMbid)) return track.releaseMbid;

    if (validMbid(track.recordingMbid)) {
        const recording = await fetchMusicBrainzRecording(
            `https://musicbrainz.org/ws/2/recording/${track.recordingMbid}?inc=releases&fmt=json`,
        );
        const releaseMbid = selectRelease(
            recording.releases ?? [],
            track.album,
        );
        return releaseMbid;
    }

    if (!track.artist || !track.name) return null;

    const query = `recording:"${escapeSearchTerm(track.name)}" AND artist:"${escapeSearchTerm(track.artist)}"`;
    const params = new URLSearchParams({
        query,
        fmt: "json",
        limit: "5",
        inc: "releases",
    });
    const results = await fetchMusicBrainzRecording(
        `https://musicbrainz.org/ws/2/recording/?${params}`,
    );
    const recordings = results.recordings;
    const releases = recordings?.flatMap((recording) => recording.releases ?? []) ?? [];
    return selectRelease(releases, track.album);
}

async function resolveFromMusicBrainz(
    track: Track,
    verboseLogging: boolean,
): Promise<string | null> {
    try {
        const releaseMbid = await findReleaseMbid(track);
        return releaseMbid ? coverArtUrl(releaseMbid) : null;
    } catch (error) {
        if (verboseLogging) {
            console.warn(
                "[Multi-Scrobbler] Could not resolve artwork with MusicBrainz:",
                error,
            );
        }
        return null;
    }
}

export function getAlbumArtworkUrl(
    track: Track,
    verboseLogging = false,
): Promise<string | null> {
    if (usableImageUrl(track.albumArt)) return Promise.resolve(track.albumArt);

    const cacheKey =
    track.releaseMbid ||
    track.recordingMbid ||
    `${track.artist.toLowerCase()}|${track.name.toLowerCase()}|${track.album.toLowerCase()}`;
    const cached = artworkCache.get(cacheKey);
    if (cached) return cached;

    const pending = resolveFromMusicBrainz(track, verboseLogging);
    artworkCache.set(cacheKey, pending);
    if (artworkCache.size > 100) {
        const oldestKey = artworkCache.keys().next().value;
        if (oldestKey) artworkCache.delete(oldestKey);
    }
    return pending;
}
