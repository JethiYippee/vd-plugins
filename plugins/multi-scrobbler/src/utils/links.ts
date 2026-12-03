import { ActivityButton, ServiceType, Track } from "../../../defs";

const MAX_BUTTON_URL_LENGTH = 512;

const isMbid = (value?: string): value is string =>
    Boolean(
        value &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          value,
      ),
    );

function isAllowedServiceUrl(
    value: string | undefined,
    hosts: string[],
): value is string {
    if (!value) return false;

    try {
        const url = new URL(value);
        return (
            url.protocol === "https:" &&
        hosts.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`))
        );
    } catch {
        return false;
    }
}

export function getProfileUrl(service: ServiceType, username: string): string {
    const encodedUsername = encodeURIComponent(username);
    switch (service) {
        case "lastfm":
            return `https://www.last.fm/user/${encodedUsername}`;
        case "librefm":
            return `https://libre.fm/user/${encodedUsername}`;
        case "listenbrainz":
            return `https://listenbrainz.org/user/${encodedUsername}/`;
    }
}

export function getTrackUrl(
    service: ServiceType,
    track: Track,
    username: string,
): string {
    switch (service) {
        case "lastfm":
            return isAllowedServiceUrl(track.url, ["last.fm"])
                ? track.url
                : track.artist && track.name
                    ? `https://www.last.fm/music/${encodeURIComponent(track.artist)}/_/${encodeURIComponent(track.name)}`
                    : getProfileUrl(service, username);
        case "librefm":
            return isAllowedServiceUrl(track.url, ["libre.fm"])
                ? track.url
                : `https://libre.fm/user/${encodeURIComponent(username)}`;
        case "listenbrainz":
            return isMbid(track.recordingMbid)
                ? `https://listenbrainz.org/track/${track.recordingMbid}/`
                : `https://listenbrainz.org/user/${encodeURIComponent(username)}/listens/`;
    }
}

export function getTrackDetailsUrl(
    service: ServiceType,
    track: Track,
    username: string,
): string | undefined {
    switch (service) {
        case "lastfm":
            return isAllowedServiceUrl(track.url, ["last.fm"])
                ? track.url
                : track.artist && track.name
                    ? getTrackUrl(service, track, username)
                    : undefined;
        case "librefm":
            return isAllowedServiceUrl(track.url, ["libre.fm"])
                ? track.url
                : undefined;
        case "listenbrainz":
            return isMbid(track.recordingMbid)
                ? `https://listenbrainz.org/track/${track.recordingMbid}/`
                : undefined;
    }
}

export function getArtistUrl(
    service: ServiceType,
    track: Track,
): string | undefined {
    if (!track.artist) return undefined;

    switch (service) {
        case "lastfm":
            return `https://www.last.fm/music/${encodeURIComponent(track.artist)}`;
        case "librefm":
            return `https://libre.fm/music/${encodeURIComponent(track.artist)}`;
        case "listenbrainz":
            return isMbid(track.artistMbid)
                ? `https://listenbrainz.org/artist/${track.artistMbid}/`
                : undefined;
    }
}

export function getAlbumUrl(
    service: ServiceType,
    track: Track,
    username: string,
): string | undefined {
    if (!track.album) return undefined;

    switch (service) {
        case "lastfm":
            return track.artist
                ? `https://www.last.fm/music/${encodeURIComponent(track.artist)}/${encodeURIComponent(track.album)}`
                : getTrackUrl(service, track, username);
        case "librefm":
            return track.artist
                ? `https://libre.fm/music/${encodeURIComponent(track.artist)}/${encodeURIComponent(track.album)}`
                : getTrackUrl(service, track, username);
        case "listenbrainz":
            if (isMbid(track.releaseMbid)) {
                return `https://listenbrainz.org/release/${track.releaseMbid}/`;
            }
            return isMbid(track.releaseGroupMbid)
                ? `https://listenbrainz.org/release-group/${track.releaseGroupMbid}/`
                : undefined;
    }
}

export function getActivityButtons(
    service: ServiceType,
    username: string,
    track: Track,
): ActivityButton[] {
    const profileLabel = {
        lastfm: "Last.fm Profile",
        librefm: "Libre.fm Profile",
        listenbrainz: "ListenBrainz Profile",
    }[service];

    const profileUrl = getProfileUrl(service, username);
    const trackUrl = getTrackUrl(service, track, username);
    const serviceHome = {
        lastfm: "https://www.last.fm",
        librefm: "https://libre.fm",
        listenbrainz: "https://listenbrainz.org",
    }[service];
    const safeProfileUrl =
    profileUrl.length <= MAX_BUTTON_URL_LENGTH ? profileUrl : serviceHome;

    return [
        {
            label: profileLabel,
            url: safeProfileUrl,
        },
        {
            label: "View Track",
            url:
        trackUrl.length <= MAX_BUTTON_URL_LENGTH ? trackUrl : safeProfileUrl,
        },
    ];
}
