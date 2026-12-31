"""
Fetches 30-second clips of chosen genres from the Free Music Archive dataset (https://github.com/mdeff/fma).

The clips are inside one archive of 100 GB. The server answers to HTTP ranges, so only the directory of the archive and
the chosen clips are read. The clips stay outside the repository: each has its own Creative Commons licence.

    python fetch_fma.py --genre Techno --name techno --count 150
"""

import argparse
import ast
import bz2
import csv
import io
import json
import os
import random
import struct
import urllib.request
import zipfile
import zlib
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ARCHIVE = "https://os.unil.cloud.switch.ch/fma/fma_large.zip"
DATASETS = Path(os.environ.get("LYREBIRD_DATASETS", Path.home() / "lyrebird-datasets"))
FMA = DATASETS / "fma"
# More would be a burden on a server that is free to use.
CONNECTIONS = 4
TIMEOUT_SECONDS = 60
MAX_PER_ARTIST = 3
# The fixed part of the header before each file of a zip archive, and room for the name and the extra field after it.
LOCAL_HEADER_BYTES = 30
HEADER_ROOM_BYTES = 512
READ_AHEAD_BYTES = 1 << 20
HTTP_PARTIAL_CONTENT = 206


def read_range(start, length):
    request = urllib.request.Request(ARCHIVE, headers={"Range": f"bytes={start}-{start + length - 1}"})
    with urllib.request.urlopen(request, timeout=TIMEOUT_SECONDS) as response:
        if response.status != HTTP_PARTIAL_CONTENT:
            raise OSError(f"The server ignored the range: status {response.status}")
        return response.read()


class RemoteFile(io.RawIOBase):
    """Enough of a file for zipfile to find the directory at the end of the archive."""

    def __init__(self):
        with urllib.request.urlopen(urllib.request.Request(ARCHIVE, method="HEAD"), timeout=TIMEOUT_SECONDS) as head:
            self.size = int(head.headers["Content-Length"])
        self.position = 0

    def seekable(self):
        return True

    def readable(self):
        return True

    def tell(self):
        return self.position

    def seek(self, offset, whence=io.SEEK_SET):
        self.position = {io.SEEK_SET: 0, io.SEEK_CUR: self.position, io.SEEK_END: self.size}[whence] + offset
        return self.position

    def readinto(self, buffer):
        length = min(len(buffer), self.size - self.position)
        if length <= 0:
            return 0
        data = read_range(self.position, length)
        buffer[: len(data)] = data
        self.position += len(data)
        return len(data)


def archive_directory():
    """Where each clip is in the archive: track id -> [offset, compressed size, compression]. Kept for the next time."""
    cache = FMA / "fma_large_directory.json"
    if not cache.exists():
        with zipfile.ZipFile(io.BufferedReader(RemoteFile(), READ_AHEAD_BYTES)) as archive:
            directory = {
                int(Path(entry.filename).stem): [entry.header_offset, entry.compress_size, entry.compress_type]
                for entry in archive.infolist()
                if entry.filename.endswith(".mp3")
            }
        cache.write_text(json.dumps(directory))
    return {int(track): place for track, place in json.loads(cache.read_text()).items()}


def choose_tracks(genres, excluded, count, seed, available):
    """Tracks with one of the genres and none of the excluded ones, a few from each artist, in a random order."""
    csv.field_size_limit(1 << 30)
    metadata = FMA / "fma_metadata"
    with open(metadata / "genres.csv", encoding="utf-8") as file:
        ids = {row["title"]: int(row["genre_id"]) for row in csv.DictReader(file)}
    wanted, unwanted = ({ids[title] for title in titles} for titles in (genres, excluded))
    with open(metadata / "tracks.csv", encoding="utf-8") as file:
        rows = csv.reader(file)
        columns = {pair: index for index, pair in enumerate(zip(next(rows), next(rows)))}
        next(rows)
        candidates = []
        for row in rows:
            tags = set(ast.literal_eval(row[columns["track", "genres"]]))
            if tags & wanted and not tags & unwanted and int(row[0]) in available:
                candidates.append((int(row[0]), row[columns["artist", "id"]]))
    random.Random(seed).shuffle(candidates)
    chosen, per_artist = [], {}
    for track, artist in candidates:
        if per_artist.get(artist, 0) < MAX_PER_ARTIST and len(chosen) < count:
            per_artist[artist] = per_artist.get(artist, 0) + 1
            chosen.append((track, artist))
    return chosen


def fetch_clip(track, place, folder, artist):
    """Saves a clip as <track>_<artist>.mp3: the analyser reads the artist from the name."""
    target = folder / f"{track}_{artist}.mp3"
    if target.exists():
        return
    offset, size, compression = place
    data = read_range(offset, LOCAL_HEADER_BYTES + HEADER_ROOM_BYTES + size)
    name_length, extra_length = struct.unpack("<HH", data[26:LOCAL_HEADER_BYTES])
    start = LOCAL_HEADER_BYTES + name_length + extra_length
    clip = data[start : start + size]
    if compression == zipfile.ZIP_BZIP2:
        clip = bz2.decompress(clip)
    elif compression == zipfile.ZIP_DEFLATED:
        clip = zlib.decompress(clip, -zlib.MAX_WBITS)
    elif compression != zipfile.ZIP_STORED:
        raise ValueError(f"Unknown compression {compression} of track {track}")
    target.write_bytes(clip)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--genre", action="append", required=True, help="a genre of FMA; may be given many times")
    parser.add_argument("--exclude", action="append", default=[], help="leave out tracks that have this genre too")
    parser.add_argument("--name", required=True, help="the folder of the clips under fma/clips")
    parser.add_argument("--count", type=int, default=150)
    parser.add_argument("--seed", type=int, default=1)
    options = parser.parse_args()
    folder = FMA / "clips" / options.name
    folder.mkdir(parents=True, exist_ok=True)
    directory = archive_directory()
    chosen = choose_tracks(options.genre, options.exclude, options.count, options.seed, directory)
    with ThreadPoolExecutor(CONNECTIONS) as pool:
        list(pool.map(lambda item: fetch_clip(item[0], directory[item[0]], folder, item[1]), chosen))
    print(f"{len(chosen)} clips by {len({artist for _, artist in chosen})} artists in {folder}")


if __name__ == "__main__":
    main()
