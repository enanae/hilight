/*
 * The memory iOS counts a process by, for server.mjs: `footprint <pid>...` prints "<pid> <now> <highest>" in bytes for
 * each. iOS closes a page by its physical footprint, not by its resident size (what `ps` calls rss): the resident size
 * also holds files shared with other programs, and memory the page has freed that macOS has not taken back yet.
 */
#include <libproc.h>
#include <stdio.h>
#include <stdlib.h>
#include <sys/resource.h>

int main(int argc, char **argv) {
  for (int i = 1; i < argc; i++) {
    struct rusage_info_v4 usage;
    if (proc_pid_rusage(atoi(argv[i]), RUSAGE_INFO_V4, (rusage_info_t *)&usage) != 0) continue;
    printf("%s %llu %llu\n", argv[i], usage.ri_phys_footprint, usage.ri_lifetime_max_phys_footprint);
  }
  return 0;
}
