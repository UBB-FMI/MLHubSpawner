# UBB's MLHub Spawner Plugin for JupyterHub (TLJH Variant)

This repository contains the source code for UBB's MLHub spawner plugin, designed for The Littlest JupyterHub (TLJH) variant. It enables machine learning users to access high-performance machines through JupyterHub, providing them with powerful computing resources tailored for ML workloads.

The machines need to also have 'jupyterlab' installed for this to work. 

TODO: Document more about the host setup

## Features

- **High-Performance Access:**  
  Connect to remote machines equipped with advanced hardware (multiple GPUs, high core counts, large memory, etc.).

- **Tailored for Machine Learning:**  
  Designed specifically to meet the needs of ML users, allowing seamless integration of powerful compute resources into their JupyterHub experience.

## Guided launch

The spawn form uses the Hub's own Start button. Choose a GPU profile, select
a node, then review free VRAM, GPU load and system RAM usage before launching.
The profile lists nominal capacity. Node readings come from the health snapshot.
When several GPUs are present, Review uses the device with the most free memory.
Node details retain per-device statistics and history.

Active users are current Hub assignments, not a measure of GPU activity.
Email and Teams links use the assigned account address. Teams requires the
address to match the user's Microsoft sign-in. No message is sent automatically.

For TLJH, install the spawner resources and copy
`deploy/jupyterhub/templates/home.html` to `/opt/tljh/config/mlhub-templates/`.
Install `deploy/jupyterhub/90-mlhub-home.py` in
`/opt/tljh/config/jupyterhub_config.d/` and restart only JupyterHub.
The Home override extends the stock template, including its Start and Stop
scripts, and defers to the stock page when named servers are enabled.

## Data allowance

Set the display values alongside `c.MLHubSpawner.remote_hosts` in the Hub configuration:

```python
c.MLHubSpawner.data_allowance_gib = {
    "student": {"home": 30, "non_home": 100},
    "staff": {"home": 50, "non_home": 500},
}
c.MLHubSpawner.data_usage_socket = "/run/spacewatchdog-usage.sock"
c.MLHubSpawner.storage_aliases = {
    "storage-58": "Old and Brittle",
    "storage-59": "New and Reliable",
}
```

MLHub sets the auxiliary labels by stable storage ID, independently of
the Watchdog response. Unset labels fall back to Auxiliary 1 and Auxiliary 2.

Each spawn form asks Space Watchdog for the authenticated user's stored
measurements and effective thresholds over the local Unix socket. Auxiliary
storage is measured per host, not pooled. A relocated home counts on its
destination. The card highlights Main home and lists both auxiliary readings
independently. Open the info icon for scan times and file attribution.
The card is informational and does not change cleanup behavior.

The socket is optional. If disabled, unavailable, invalid or slower than
500 ms, the form still works and shows only the configured fallback
allowances with unavailable usage. With neither measurements nor valid
fallback limits the card stays hidden. Never pass an identity from form
data, or expose the lookup over HTTP.

## License

This project is licensed under the GNU General Public License v3 (GPLv3).
