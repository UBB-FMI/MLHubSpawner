# UBB's MLHub Spawner Plugin for JupyterHub (TLJH Variant)

This repository contains the source code for UBB's MLHub spawner plugin, designed for The Littlest JupyterHub (TLJH) variant. It enables machine learning users to access high-performance machines through JupyterHub, providing them with powerful computing resources tailored for ML workloads.

The machines need to also have 'jupyterlab' installed for this to work. 

TODO: Document more about the host setup

## Features

- **High-Performance Access:**  
  Connect to remote machines equipped with advanced hardware (multiple GPUs, high core counts, large memory, etc.).

- **Tailored for Machine Learning:**  
  Designed specifically to meet the needs of ML users, allowing seamless integration of powerful compute resources into their JupyterHub experience.

## Data allowance

Set the display values alongside `c.MLHubSpawner.remote_hosts` in the Hub configuration:

```python
c.MLHubSpawner.data_allowance_gib = {
    "student": {"home": 30, "non_home": 100},
    "staff": {"home": 50, "non_home": 500},
}
```

The spawn form shows only the signed-in account type's values. Non-home
allowances apply separately to each storage. This is informational; configure
the corresponding daily warnings separately in Space Watchdog. Without both
values for the selected type the card stays hidden.

## License

This project is licensed under the GNU General Public License v3 (GPLv3).
