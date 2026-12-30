# Independent agent changelog entries

The [contributor instructions](../../AGENTS.md#write-patch-notes-as-you-work) give each change its own dated file. A short random ID separates agents working on the same topic. This creates more files, but the directory doubles as an index and the [documentation check](../../scripts/quality/docs.mjs) already scans it.

Two test branches reproduced a conflict when both inserted an entry at the top of the archive. With separate files for the same date and topic, Git merged both entries and left the archive unchanged.
