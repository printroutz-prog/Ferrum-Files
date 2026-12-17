# Code signing policy

Ferrum Files 0.3.3 is unsigned. No certificate has been issued to this project. The proposed service, subject to acceptance, is [SignPath.io](https://about.signpath.io/) with a certificate from [SignPath Foundation](https://signpath.org/).

[printroutz-prog](https://github.com/printroutz-prog) is the project maintainer, reviewer and signing approver. External changes require maintainer review. Every signing request requires separate manual approval. Maintainers must use multi-factor authentication on GitHub and SignPath.

## Privacy

Ferrum Files has no analytics or automatic upload service. It retains preferences and metadata in the Windows local app data folder. Filename indexing runs locally in memory. Opening network paths, cloud-backed files, or documents in external programs can contact the services involved. Microsoft Edge WebView2 is governed by Microsoft's privacy and update settings.

## Release checklist

1. Complete [Foundation enrolment](https://signpath.org/apply) and meet [the programme conditions](https://signpath.org/terms). Enable the SignPath GitHub integration for this repository only. Require verified main branch builds and manual approval.
2. Configure the zip artifact to sign only Ferrum-Files.exe. Enforce product name Ferrum Files and the release version. Confirm the project and artifact configuration with SignPath.
3. In repository Actions settings set SIGNPATH_ORGANIZATION_ID, SIGNPATH_PROJECT_SLUG, SIGNPATH_SIGNING_POLICY_SLUG and SIGNPATH_ARTIFACT_CONFIGURATION_SLUG as variables. Store a submit-only token in the secret SIGNPATH_API_TOKEN. Set SIGNPATH_ENABLED to true only after setup.
4. Review the exact commit, dependencies and workflow. Run Windows build and signing manually from main with signing selected. Check the origin and approve in SignPath. The workflow verifies the Authenticode signature before uploading the signed artifact. Signing never runs on pull requests.
5. Verify the downloaded signed executable, publish its SHA-256 alongside its exact source revision, and update the download page. Do not label unsigned releases as signed.
