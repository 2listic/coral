# Schema Docs

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `combining`      |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

<blockquote>

| One of(Option)                |
| ----------------------------- |
| [profiledRequest](#oneOf_i0)  |
| [request](#oneOf_i1)          |
| [response](#oneOf_i2)         |
| [registryProgress](#oneOf_i3) |

<blockquote>

## <a id="oneOf_i0"></a>1. Property `root > oneOf > profiledRequest`

|                           |                         |
| ------------------------- | ----------------------- |
| **Type**                  | `object`                |
| **Required**              | No                      |
| **Additional properties** | Not allowed             |
| **Defined in**            | #/$defs/profiledRequest |

<details>
<summary>
<strong> <a id="oneOf_i0_request"></a>1.1. [Required] Property root > oneOf > item 0 > request</strong>  

</summary>
<blockquote>

|                           |                 |
| ------------------------- | --------------- |
| **Type**                  | `combining`     |
| **Required**              | Yes             |
| **Additional properties** | Not allowed     |
| **Defined in**            | #/$defs/request |

<blockquote>

| One of(Option)                         |
| -------------------------------------- |
| [item 0](#oneOf_i0_request_oneOf_i0)   |
| [item 1](#oneOf_i0_request_oneOf_i1)   |
| [item 2](#oneOf_i0_request_oneOf_i2)   |
| [item 3](#oneOf_i0_request_oneOf_i3)   |
| [item 4](#oneOf_i0_request_oneOf_i4)   |
| [item 5](#oneOf_i0_request_oneOf_i5)   |
| [item 6](#oneOf_i0_request_oneOf_i6)   |
| [item 7](#oneOf_i0_request_oneOf_i7)   |
| [item 8](#oneOf_i0_request_oneOf_i8)   |
| [item 9](#oneOf_i0_request_oneOf_i9)   |
| [item 10](#oneOf_i0_request_oneOf_i10) |
| [item 11](#oneOf_i0_request_oneOf_i11) |
| [item 12](#oneOf_i0_request_oneOf_i12) |
| [item 13](#oneOf_i0_request_oneOf_i13) |
| [item 14](#oneOf_i0_request_oneOf_i14) |
| [item 15](#oneOf_i0_request_oneOf_i15) |
| [item 16](#oneOf_i0_request_oneOf_i16) |
| [item 17](#oneOf_i0_request_oneOf_i17) |

<blockquote>

#### <a id="oneOf_i0_request_oneOf_i0"></a>1.1.1. Property `root > oneOf > item 0 > request > oneOf > item 0`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

<details>
<summary>
<strong> <a id="oneOf_i0_request_oneOf_i0_operation"></a>1.1.1.1. [Optional] Property root > oneOf > item 0 > request > oneOf > item 0 > operation</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | No      |

Specific value: `"describe"`

</blockquote>
</details>

</blockquote>
<blockquote>

#### <a id="oneOf_i0_request_oneOf_i1"></a>1.1.2. Property `root > oneOf > item 0 > request > oneOf > item 1`

|                           |             |
| ------------------------- | ----------- |
| **Type**                  | `object`    |
| **Required**              | No          |
| **Additional properties** | Not allowed |

<details>
<summary>
<strong> <a id="oneOf_i0_request_oneOf_i1_version"></a>1.1.2.1. [Optional] Property root > oneOf > item 0 > request > oneOf > item 1 > version</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_oneOf_i1_operation"></a>1.1.2.2. [Optional] Property root > oneOf > item 0 > request > oneOf > item 1 > operation</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | No      |

Specific value: `"discover_nodes"`

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_oneOf_i1_configuration_digest"></a>1.1.2.3. [Required] Property root > oneOf > item 0 > request > oneOf > item 1 > configuration_digest</strong>  

</summary>
<blockquote>

|                        |                                                      |
| ---------------------- | ---------------------------------------------------- |
| **Type**               | `string`                                             |
| **Required**           | Yes                                                  |
| **Same definition as** | [registry_digest](#oneOf_i0_request_registry_digest) |

**Description:** SHA-256 digest. Protocol v1 hashes the RFC 8785 canonical JSON representation.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_oneOf_i1_scope"></a>1.1.2.4. [Optional] Property root > oneOf > item 0 > request > oneOf > item 1 > scope</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_oneOf_i1_query"></a>1.1.2.5. [Optional] Property root > oneOf > item 0 > request > oneOf > item 1 > query</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

</blockquote>
</details>

</blockquote>
<blockquote>

#### <a id="oneOf_i0_request_oneOf_i2"></a>1.1.3. Property `root > oneOf > item 0 > request > oneOf > item 2`

|                           |             |
| ------------------------- | ----------- |
| **Type**                  | `object`    |
| **Required**              | No          |
| **Additional properties** | Not allowed |

<details>
<summary>
<strong> <a id="oneOf_i0_request_oneOf_i2_version"></a>1.1.3.1. [Optional] Property root > oneOf > item 0 > request > oneOf > item 2 > version</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_oneOf_i2_operation"></a>1.1.3.2. [Optional] Property root > oneOf > item 0 > request > oneOf > item 2 > operation</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | No      |

Specific value: `"inspect_discovered_nodes"`

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_oneOf_i2_configuration_digest"></a>1.1.3.3. [Required] Property root > oneOf > item 0 > request > oneOf > item 2 > configuration_digest</strong>  

</summary>
<blockquote>

|                        |                                                      |
| ---------------------- | ---------------------------------------------------- |
| **Type**               | `string`                                             |
| **Required**           | Yes                                                  |
| **Same definition as** | [registry_digest](#oneOf_i0_request_registry_digest) |

**Description:** SHA-256 digest. Protocol v1 hashes the RFC 8785 canonical JSON representation.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_oneOf_i2_scope"></a>1.1.3.4. [Required] Property root > oneOf > item 0 > request > oneOf > item 2 > scope</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | Yes              |
| **Additional properties** | Any type allowed |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_oneOf_i2_candidate_ids"></a>1.1.3.5. [Required] Property root > oneOf > item 0 > request > oneOf > item 2 > candidate_ids</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | Yes              |
| **Additional properties** | Any type allowed |

</blockquote>
</details>

</blockquote>
<blockquote>

#### <a id="oneOf_i0_request_oneOf_i3"></a>1.1.4. Property `root > oneOf > item 0 > request > oneOf > item 3`

|                           |             |
| ------------------------- | ----------- |
| **Type**                  | `object`    |
| **Required**              | No          |
| **Additional properties** | Not allowed |

<details>
<summary>
<strong> <a id="oneOf_i0_request_oneOf_i3_version"></a>1.1.4.1. [Optional] Property root > oneOf > item 0 > request > oneOf > item 3 > version</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_oneOf_i3_operation"></a>1.1.4.2. [Optional] Property root > oneOf > item 0 > request > oneOf > item 3 > operation</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | No      |

Specific value: `"import_workflow_source"`

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_oneOf_i3_configuration_digest"></a>1.1.4.3. [Required] Property root > oneOf > item 0 > request > oneOf > item 3 > configuration_digest</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | Yes              |
| **Additional properties** | Any type allowed |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_oneOf_i3_source"></a>1.1.4.4. [Required] Property root > oneOf > item 0 > request > oneOf > item 3 > source</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | Yes              |
| **Additional properties** | Any type allowed |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_oneOf_i3_language"></a>1.1.4.5. [Optional] Property root > oneOf > item 0 > request > oneOf > item 3 > language</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_oneOf_i3_arguments"></a>1.1.4.6. [Optional] Property root > oneOf > item 0 > request > oneOf > item 3 > arguments</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_oneOf_i3_options"></a>1.1.4.7. [Optional] Property root > oneOf > item 0 > request > oneOf > item 3 > options</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

</blockquote>
</details>

</blockquote>
<blockquote>

#### <a id="oneOf_i0_request_oneOf_i4"></a>1.1.5. Property `root > oneOf > item 0 > request > oneOf > item 4`

|                           |             |
| ------------------------- | ----------- |
| **Type**                  | `object`    |
| **Required**              | No          |
| **Additional properties** | Not allowed |

<details>
<summary>
<strong> <a id="oneOf_i0_request_oneOf_i4_operation"></a>1.1.5.1. [Optional] Property root > oneOf > item 0 > request > oneOf > item 4 > operation</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | No      |

Specific value: `"configure"`

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_oneOf_i4_version"></a>1.1.5.2. [Optional] Property root > oneOf > item 0 > request > oneOf > item 4 > version</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_oneOf_i4_configuration"></a>1.1.5.3. [Required] Property root > oneOf > item 0 > request > oneOf > item 4 > configuration</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | Yes              |
| **Additional properties** | Any type allowed |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_oneOf_i4_validate_only"></a>1.1.5.4. [Optional] Property root > oneOf > item 0 > request > oneOf > item 4 > validate_only</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_oneOf_i4_configuration_digest"></a>1.1.5.5. [Required] Property root > oneOf > item 0 > request > oneOf > item 4 > configuration_digest</strong>  

</summary>
<blockquote>

|                        |                                                      |
| ---------------------- | ---------------------------------------------------- |
| **Type**               | `string`                                             |
| **Required**           | Yes                                                  |
| **Same definition as** | [registry_digest](#oneOf_i0_request_registry_digest) |

**Description:** SHA-256 digest. Protocol v1 hashes the RFC 8785 canonical JSON representation.

</blockquote>
</details>

</blockquote>
<blockquote>

#### <a id="oneOf_i0_request_oneOf_i5"></a>1.1.6. Property `root > oneOf > item 0 > request > oneOf > item 5`

|                           |             |
| ------------------------- | ----------- |
| **Type**                  | `object`    |
| **Required**              | No          |
| **Additional properties** | Not allowed |

<details>
<summary>
<strong> <a id="oneOf_i0_request_oneOf_i5_version"></a>1.1.6.1. [Optional] Property root > oneOf > item 0 > request > oneOf > item 5 > version</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_oneOf_i5_network"></a>1.1.6.2. [Required] Property root > oneOf > item 0 > request > oneOf > item 5 > network</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | Yes              |
| **Additional properties** | Any type allowed |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_oneOf_i5_configuration_digest"></a>1.1.6.3. [Required] Property root > oneOf > item 0 > request > oneOf > item 5 > configuration_digest</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | Yes              |
| **Additional properties** | Any type allowed |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_oneOf_i5_registry_digest"></a>1.1.6.4. [Required] Property root > oneOf > item 0 > request > oneOf > item 5 > registry_digest</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | Yes              |
| **Additional properties** | Any type allowed |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_oneOf_i5_operation"></a>1.1.6.5. [Optional] Property root > oneOf > item 0 > request > oneOf > item 5 > operation</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | No      |

Specific value: `"validate"`

</blockquote>
</details>

</blockquote>
<blockquote>

#### <a id="oneOf_i0_request_oneOf_i6"></a>1.1.7. Property `root > oneOf > item 0 > request > oneOf > item 6`

|                           |             |
| ------------------------- | ----------- |
| **Type**                  | `object`    |
| **Required**              | No          |
| **Additional properties** | Not allowed |

<details>
<summary>
<strong> <a id="oneOf_i0_request_oneOf_i6_version"></a>1.1.7.1. [Optional] Property root > oneOf > item 0 > request > oneOf > item 6 > version</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_oneOf_i6_network"></a>1.1.7.2. [Required] Property root > oneOf > item 0 > request > oneOf > item 6 > network</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | Yes              |
| **Additional properties** | Any type allowed |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_oneOf_i6_configuration_digest"></a>1.1.7.3. [Required] Property root > oneOf > item 0 > request > oneOf > item 6 > configuration_digest</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | Yes              |
| **Additional properties** | Any type allowed |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_oneOf_i6_registry_digest"></a>1.1.7.4. [Required] Property root > oneOf > item 0 > request > oneOf > item 6 > registry_digest</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | Yes              |
| **Additional properties** | Any type allowed |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_oneOf_i6_operation"></a>1.1.7.5. [Optional] Property root > oneOf > item 0 > request > oneOf > item 6 > operation</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | No      |

Specific value: `"submit"`

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_oneOf_i6_accept_partial"></a>1.1.7.6. [Optional] Property root > oneOf > item 0 > request > oneOf > item 6 > accept_partial</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_oneOf_i6_request_key"></a>1.1.7.7. [Optional] Property root > oneOf > item 0 > request > oneOf > item 6 > request_key</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

</blockquote>
</details>

</blockquote>
<blockquote>

#### <a id="oneOf_i0_request_oneOf_i7"></a>1.1.8. Property `root > oneOf > item 0 > request > oneOf > item 7`

|                           |             |
| ------------------------- | ----------- |
| **Type**                  | `object`    |
| **Required**              | No          |
| **Additional properties** | Not allowed |

<details>
<summary>
<strong> <a id="oneOf_i0_request_oneOf_i7_version"></a>1.1.8.1. [Optional] Property root > oneOf > item 0 > request > oneOf > item 7 > version</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_oneOf_i7_operation"></a>1.1.8.2. [Optional] Property root > oneOf > item 0 > request > oneOf > item 7 > operation</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | No      |

Specific value: `"logs"`

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_oneOf_i7_run_id"></a>1.1.8.3. [Required] Property root > oneOf > item 0 > request > oneOf > item 7 > run_id</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | Yes              |
| **Additional properties** | Any type allowed |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_oneOf_i7_cursor"></a>1.1.8.4. [Optional] Property root > oneOf > item 0 > request > oneOf > item 7 > cursor</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_oneOf_i7_limit"></a>1.1.8.5. [Optional] Property root > oneOf > item 0 > request > oneOf > item 7 > limit</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

</blockquote>
</details>

</blockquote>
<blockquote>

#### <a id="oneOf_i0_request_oneOf_i8"></a>1.1.9. Property `root > oneOf > item 0 > request > oneOf > item 8`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

##### <a id="autogenerated_heading_2"></a>1.1.9.1. The following properties are required
* run_id

<details>
<summary>
<strong> <a id="oneOf_i0_request_oneOf_i8_operation"></a>1.1.9.2. [Optional] Property root > oneOf > item 0 > request > oneOf > item 8 > operation</strong>  

</summary>
<blockquote>

|              |                    |
| ------------ | ------------------ |
| **Type**     | `enum (of string)` |
| **Required** | No                 |

Must be one of:
* "outputs"
* "cancel"
* "pause"
* "resume"
* "replay"
* "export_run_bash"

</blockquote>
</details>

</blockquote>
<blockquote>

#### <a id="oneOf_i0_request_oneOf_i9"></a>1.1.10. Property `root > oneOf > item 0 > request > oneOf > item 9`

|                           |             |
| ------------------------- | ----------- |
| **Type**                  | `object`    |
| **Required**              | No          |
| **Additional properties** | Not allowed |

<details>
<summary>
<strong> <a id="oneOf_i0_request_oneOf_i9_version"></a>1.1.10.1. [Optional] Property root > oneOf > item 0 > request > oneOf > item 9 > version</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | No      |

Specific value: `1`

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_oneOf_i9_operation"></a>1.1.10.2. [Optional] Property root > oneOf > item 0 > request > oneOf > item 9 > operation</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | No      |

Specific value: `"status"`

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_oneOf_i9_run_id"></a>1.1.10.3. [Required] Property root > oneOf > item 0 > request > oneOf > item 9 > run_id</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | Yes              |
| **Additional properties** | Any type allowed |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_oneOf_i9_network"></a>1.1.10.4. [Optional] Property root > oneOf > item 0 > request > oneOf > item 9 > network</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

</blockquote>
</details>

</blockquote>
<blockquote>

#### <a id="oneOf_i0_request_oneOf_i10"></a>1.1.11. Property `root > oneOf > item 0 > request > oneOf > item 10`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

##### <a id="autogenerated_heading_3"></a>1.1.11.1. The following properties are required
* document

<details>
<summary>
<strong> <a id="oneOf_i0_request_oneOf_i10_operation"></a>1.1.11.2. [Optional] Property root > oneOf > item 0 > request > oneOf > item 10 > operation</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | No      |

Specific value: `"migrate"`

</blockquote>
</details>

</blockquote>
<blockquote>

#### <a id="oneOf_i0_request_oneOf_i11"></a>1.1.12. Property `root > oneOf > item 0 > request > oneOf > item 11`

|                           |             |
| ------------------------- | ----------- |
| **Type**                  | `combining` |
| **Required**              | No          |
| **Additional properties** | Not allowed |

<blockquote>

| One of(Option)                                 |
| ---------------------------------------------- |
| [item 0](#oneOf_i0_request_oneOf_i11_oneOf_i0) |
| [item 1](#oneOf_i0_request_oneOf_i11_oneOf_i1) |

<blockquote>

##### <a id="oneOf_i0_request_oneOf_i11_oneOf_i0"></a>1.1.12.1. Property `root > oneOf > item 0 > request > oneOf > item 11 > oneOf > item 0`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_4"></a>1.1.12.1.1. The following properties are required
* qualified_id

</blockquote>
<blockquote>

##### <a id="oneOf_i0_request_oneOf_i11_oneOf_i1"></a>1.1.12.2. Property `root > oneOf > item 0 > request > oneOf > item 11 > oneOf > item 1`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_5"></a>1.1.12.2.1. The following properties are required
* node_path

</blockquote>

</blockquote>

##### <a id="autogenerated_heading_6"></a>1.1.12.3. If (offset = null)

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_7"></a>1.1.12.3.1. The following properties are required
* artifact_revision

<details>
<summary>
<strong> <a id="oneOf_i0_request_oneOf_i11_version"></a>1.1.12.4. [Optional] Property root > oneOf > item 0 > request > oneOf > item 11 > version</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_oneOf_i11_operation"></a>1.1.12.5. [Optional] Property root > oneOf > item 0 > request > oneOf > item 11 > operation</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | No      |

Specific value: `"artifact"`

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_oneOf_i11_run_id"></a>1.1.12.6. [Required] Property root > oneOf > item 0 > request > oneOf > item 11 > run_id</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | Yes              |
| **Additional properties** | Any type allowed |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_oneOf_i11_name"></a>1.1.12.7. [Required] Property root > oneOf > item 0 > request > oneOf > item 11 > name</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | Yes              |
| **Additional properties** | Any type allowed |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_oneOf_i11_offset"></a>1.1.12.8. [Required] Property root > oneOf > item 0 > request > oneOf > item 11 > offset</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | Yes              |
| **Additional properties** | Any type allowed |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_oneOf_i11_qualified_id"></a>1.1.12.9. [Optional] Property root > oneOf > item 0 > request > oneOf > item 11 > qualified_id</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_oneOf_i11_node_path"></a>1.1.12.10. [Optional] Property root > oneOf > item 0 > request > oneOf > item 11 > node_path</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_oneOf_i11_artifact_revision"></a>1.1.12.11. [Optional] Property root > oneOf > item 0 > request > oneOf > item 11 > artifact_revision</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

</blockquote>
</details>

</blockquote>
<blockquote>

#### <a id="oneOf_i0_request_oneOf_i12"></a>1.1.13. Property `root > oneOf > item 0 > request > oneOf > item 12`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

##### <a id="autogenerated_heading_8"></a>1.1.13.1. The following properties are required
* location_id
* configuration_digest

<details>
<summary>
<strong> <a id="oneOf_i0_request_oneOf_i12_operation"></a>1.1.13.2. [Optional] Property root > oneOf > item 0 > request > oneOf > item 12 > operation</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | No      |

Specific value: `"list_workflows"`

</blockquote>
</details>

</blockquote>
<blockquote>

#### <a id="oneOf_i0_request_oneOf_i13"></a>1.1.14. Property `root > oneOf > item 0 > request > oneOf > item 13`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

##### <a id="autogenerated_heading_9"></a>1.1.14.1. The following properties are required
* location_id
* configuration_digest
* workflow_name

<details>
<summary>
<strong> <a id="oneOf_i0_request_oneOf_i13_operation"></a>1.1.14.2. [Optional] Property root > oneOf > item 0 > request > oneOf > item 13 > operation</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | No      |

Specific value: `"read_workflow"`

</blockquote>
</details>

</blockquote>
<blockquote>

#### <a id="oneOf_i0_request_oneOf_i14"></a>1.1.15. Property `root > oneOf > item 0 > request > oneOf > item 14`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

##### <a id="autogenerated_heading_10"></a>1.1.15.1. The following properties are required
* location_id
* configuration_digest
* workflow_name
* network

<details>
<summary>
<strong> <a id="oneOf_i0_request_oneOf_i14_operation"></a>1.1.15.2. [Optional] Property root > oneOf > item 0 > request > oneOf > item 14 > operation</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | No      |

Specific value: `"write_workflow"`

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_oneOf_i14_expected_revision"></a>1.1.15.3. [Required] Property root > oneOf > item 0 > request > oneOf > item 14 > expected_revision</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `combining`      |
| **Required**              | Yes              |
| **Additional properties** | Any type allowed |

<blockquote>

| Any of(Option)                                                             |
| -------------------------------------------------------------------------- |
| [workflowRevision](#oneOf_i0_request_oneOf_i14_expected_revision_anyOf_i0) |
| [item 1](#oneOf_i0_request_oneOf_i14_expected_revision_anyOf_i1)           |

<blockquote>

###### <a id="oneOf_i0_request_oneOf_i14_expected_revision_anyOf_i0"></a>1.1.15.3.1. Property `root > oneOf > item 0 > request > oneOf > item 14 > expected_revision > anyOf > workflowRevision`

|                |                          |
| -------------- | ------------------------ |
| **Type**       | `string`                 |
| **Required**   | No                       |
| **Defined in** | #/$defs/workflowRevision |

**Description:** SHA-256 of the persisted file bytes.

| Restrictions                      |                                                                                                     |
| --------------------------------- | --------------------------------------------------------------------------------------------------- |
| **Must match regular expression** | ```^sha256:[0-9a-f]{64}$``` [Test](https://regex101.com/?regex=%5Esha256%3A%5B0-9a-f%5D%7B64%7D%24) |

</blockquote>
<blockquote>

###### <a id="oneOf_i0_request_oneOf_i14_expected_revision_anyOf_i1"></a>1.1.15.3.2. Property `root > oneOf > item 0 > request > oneOf > item 14 > expected_revision > anyOf > item 1`

|              |        |
| ------------ | ------ |
| **Type**     | `null` |
| **Required** | No     |

</blockquote>

</blockquote>

</blockquote>
</details>

</blockquote>
<blockquote>

#### <a id="oneOf_i0_request_oneOf_i15"></a>1.1.16. Property `root > oneOf > item 0 > request > oneOf > item 15`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

##### <a id="autogenerated_heading_11"></a>1.1.16.1. The following properties are required
* target_type
* connections
* configuration_digest

<details>
<summary>
<strong> <a id="oneOf_i0_request_oneOf_i15_operation"></a>1.1.16.2. [Optional] Property root > oneOf > item 0 > request > oneOf > item 15 > operation</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | No      |

Specific value: `"resolve_files"`

</blockquote>
</details>

</blockquote>
<blockquote>

#### <a id="oneOf_i0_request_oneOf_i16"></a>1.1.17. Property `root > oneOf > item 0 > request > oneOf > item 16`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

##### <a id="autogenerated_heading_12"></a>1.1.17.1. The following properties are required
* target_type
* resource_id
* configuration_digest

<details>
<summary>
<strong> <a id="oneOf_i0_request_oneOf_i16_operation"></a>1.1.17.2. [Optional] Property root > oneOf > item 0 > request > oneOf > item 16 > operation</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | No      |

Specific value: `"read_parameters"`

</blockquote>
</details>

</blockquote>
<blockquote>

#### <a id="oneOf_i0_request_oneOf_i17"></a>1.1.18. Property `root > oneOf > item 0 > request > oneOf > item 17`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

##### <a id="autogenerated_heading_13"></a>1.1.18.1. The following properties are required
* target_type
* resource_id
* configuration_digest
* parameters

<details>
<summary>
<strong> <a id="oneOf_i0_request_oneOf_i17_operation"></a>1.1.18.2. [Optional] Property root > oneOf > item 0 > request > oneOf > item 17 > operation</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | No      |

Specific value: `"write_parameters"`

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_oneOf_i17_expected_revision"></a>1.1.18.3. [Required] Property root > oneOf > item 0 > request > oneOf > item 17 > expected_revision</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | Yes      |

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

</blockquote>

</blockquote>

<details>
<summary>
<strong> <a id="oneOf_i0_request_version"></a>1.1.19. [Required] Property root > oneOf > item 0 > request > version</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | Yes     |

Specific value: `1`

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_operation"></a>1.1.20. [Required] Property root > oneOf > item 0 > request > operation</strong>  

</summary>
<blockquote>

|                |                    |
| -------------- | ------------------ |
| **Type**       | `enum (of string)` |
| **Required**   | Yes                |
| **Defined in** | #/$defs/operation  |

Must be one of:
* "describe"
* "discover_nodes"
* "inspect_discovered_nodes"
* "import_workflow_source"
* "configure"
* "validate"
* "submit"
* "status"
* "logs"
* "outputs"
* "cancel"
* "pause"
* "resume"
* "replay"
* "export_run_bash"
* "migrate"
* "artifact"
* "list_workflows"
* "read_workflow"
* "write_workflow"
* "resolve_files"
* "read_parameters"
* "write_parameters"

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_scope"></a>1.1.21. [Optional] Property root > oneOf > item 0 > request > scope</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

| Restrictions   |     |
| -------------- | --- |
| **Min length** | 1   |
| **Max length** | 256 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_query"></a>1.1.22. [Optional] Property root > oneOf > item 0 > request > query</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

| Restrictions   |     |
| -------------- | --- |
| **Max length** | 512 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_candidate_ids"></a>1.1.23. [Optional] Property root > oneOf > item 0 > request > candidate_ids</strong>  

</summary>
<blockquote>

|              |                   |
| ------------ | ----------------- |
| **Type**     | `array of string` |
| **Required** | No                |

|                      | Array restrictions |
| -------------------- | ------------------ |
| **Min items**        | 1                  |
| **Max items**        | 32                 |
| **Items unicity**    | True               |
| **Additional items** | False              |
| **Tuple validation** | See below          |

| Each item of this array must be                              | Description |
| ------------------------------------------------------------ | ----------- |
| [candidate_ids items](#oneOf_i0_request_candidate_ids_items) | -           |

##### <a id="autogenerated_heading_14"></a>1.1.23.1. root > oneOf > item 0 > request > candidate_ids > candidate_ids items

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

| Restrictions   |      |
| -------------- | ---- |
| **Min length** | 1    |
| **Max length** | 1024 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_source"></a>1.1.24. [Optional] Property root > oneOf > item 0 > request > source</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

| Restrictions   |        |
| -------------- | ------ |
| **Min length** | 1      |
| **Max length** | 262144 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_language"></a>1.1.25. [Optional] Property root > oneOf > item 0 > request > language</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

| Restrictions   |     |
| -------------- | --- |
| **Min length** | 1   |
| **Max length** | 128 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_arguments"></a>1.1.26. [Optional] Property root > oneOf > item 0 > request > arguments</strong>  

</summary>
<blockquote>

|              |                   |
| ------------ | ----------------- |
| **Type**     | `array of string` |
| **Required** | No                |

|                      | Array restrictions |
| -------------------- | ------------------ |
| **Min items**        | N/A                |
| **Max items**        | 256                |
| **Items unicity**    | False              |
| **Additional items** | False              |
| **Tuple validation** | See below          |

| Each item of this array must be                      | Description |
| ---------------------------------------------------- | ----------- |
| [arguments items](#oneOf_i0_request_arguments_items) | -           |

##### <a id="autogenerated_heading_15"></a>1.1.26.1. root > oneOf > item 0 > request > arguments > arguments items

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

| Restrictions   |       |
| -------------- | ----- |
| **Max length** | 16384 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_options"></a>1.1.27. [Optional] Property root > oneOf > item 0 > request > options</strong>  

</summary>
<blockquote>

|                           |                                                                                                       |
| ------------------------- | ----------------------------------------------------------------------------------------------------- |
| **Type**                  | `object`                                                                                              |
| **Required**              | No                                                                                                    |
| **Additional properties** | [Each additional property must conform to the schema](#oneOf_i0_request_options_additionalProperties) |

<details>
<summary>
<strong> <a id="oneOf_i0_request_options_additionalProperties"></a>1.1.27.1. Property root > oneOf > item 0 > request > options > additionalProperties</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

| Restrictions   |       |
| -------------- | ----- |
| **Max length** | 16384 |

</blockquote>
</details>

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network"></a>1.1.28. [Optional] Property root > oneOf > item 0 > request > network</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `combining`      |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

<blockquote>

| Any of(Option)                                          |
| ------------------------------------------------------- |
| [Saved workflow v1](#oneOf_i0_request_network_anyOf_i0) |
| [network](#oneOf_i0_request_network_anyOf_i1)           |

<blockquote>

##### <a id="oneOf_i0_request_network_anyOf_i0"></a>1.1.28.1. Property `root > oneOf > item 0 > request > network > anyOf > Saved workflow v1`

**Title:** Saved workflow v1

|                           |                         |
| ------------------------- | ----------------------- |
| **Type**                  | `object`                |
| **Required**              | No                      |
| **Additional properties** | Not allowed             |
| **Defined in**            | workflow-v1.schema.json |

**Description:** The canonical saved graph. The backend additionally validates links, scopes, type compatibility and execution semantics.

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_version"></a>1.1.28.1.1. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > version</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | Yes     |

Specific value: `1`

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_required_features"></a>1.1.28.1.2. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > required_features</strong>  

</summary>
<blockquote>

|                |                                      |
| -------------- | ------------------------------------ |
| **Type**       | `array of string`                    |
| **Required**   | No                                   |
| **Defined in** | common.schema.json#/$defs/featureIds |

|                      | Array restrictions |
| -------------------- | ------------------ |
| **Min items**        | N/A                |
| **Max items**        | N/A                |
| **Items unicity**    | True               |
| **Additional items** | False              |
| **Tuple validation** | See below          |

| Each item of this array must be                                                       | Description |
| ------------------------------------------------------------------------------------- | ----------- |
| [required_features items](#oneOf_i0_request_network_anyOf_i0_required_features_items) | -           |

###### <a id="autogenerated_heading_16"></a>1.1.28.1.2.1. root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > required_features > required_features items

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_extensions"></a>1.1.28.1.3. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions</strong>  

</summary>
<blockquote>

|                           |                                                                                                                           |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| **Type**                  | `object`                                                                                                                  |
| **Required**              | No                                                                                                                        |
| **Additional properties** | [Each additional property must conform to the schema](#oneOf_i0_request_network_anyOf_i0_extensions_additionalProperties) |

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles"></a>1.1.28.1.3.1. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles</strong>  

</summary>
<blockquote>

|              |                   |
| ------------ | ----------------- |
| **Type**     | `array of object` |
| **Required** | No                |

**Description:** Resolved backend profiles for transparent linked groups.

|                      | Array restrictions |
| -------------------- | ------------------ |
| **Min items**        | N/A                |
| **Max items**        | N/A                |
| **Items unicity**    | False              |
| **Additional items** | False              |
| **Tuple validation** | See below          |

| Each item of this array must be                                                                                | Description |
| -------------------------------------------------------------------------------------------------------------- | ----------- |
| [linked_workflow_profiles items](#oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items) | -           |

###### <a id="autogenerated_heading_17"></a>1.1.28.1.3.1.1. root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items

|                           |             |
| ------------------------- | ----------- |
| **Type**                  | `object`    |
| **Required**              | No          |
| **Additional properties** | Not allowed |

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_node_path"></a>1.1.28.1.3.1.1.1. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > node_path</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `array` |
| **Required** | Yes     |

|                      | Array restrictions |
| -------------------- | ------------------ |
| **Min items**        | 1                  |
| **Max items**        | N/A                |
| **Items unicity**    | False              |
| **Additional items** | False              |
| **Tuple validation** | See below          |

| Each item of this array must be                                                                            | Description |
| ---------------------------------------------------------------------------------------------------------- | ----------- |
| [identifier](#oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_node_path_items) | -           |

###### <a id="autogenerated_heading_18"></a>1.1.28.1.3.1.1.1.1. root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > node_path > identifier

|                        |                                                                                                                           |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| **Type**               | `string`                                                                                                                  |
| **Required**           | No                                                                                                                        |
| **Same definition as** | [oneOf_i0_request_network_anyOf_i0_extensions_propertyNames](#oneOf_i0_request_network_anyOf_i0_extensions_propertyNames) |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document"></a>1.1.28.1.3.1.1.2. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document</strong>  

</summary>
<blockquote>

**Title:** Backend settings document

|                           |                              |
| ------------------------- | ---------------------------- |
| **Type**                  | `object`                     |
| **Required**              | Yes                          |
| **Additional properties** | Not allowed                  |
| **Defined in**            | backend-settings.schema.json |

**Description:** A backend settings profile: the identity of the backend it targets and its root parameter tree, such as the file passed as `--configuration CONFIG_FILE`.

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_backend"></a>1.1.28.1.3.1.1.2.1. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document > backend</strong>  

</summary>
<blockquote>

|                           |                                           |
| ------------------------- | ----------------------------------------- |
| **Type**                  | `object`                                  |
| **Required**              | Yes                                       |
| **Additional properties** | Any type allowed                          |
| **Defined in**            | common.schema.json#/$defs/backendIdentity |

**Description:** Names a backend and its plugins independently of installation paths.

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_backend_id"></a>1.1.28.1.3.1.1.2.1.1. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document > backend > id</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | Yes      |

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_backend_plugin"></a>1.1.28.1.3.1.1.2.1.2. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document > backend > plugin</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

| Restrictions                      |                                                                                                                   |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| **Must match regular expression** | ```^[A-Za-z0-9][A-Za-z0-9_.-]*$``` [Test](https://regex101.com/?regex=%5E%5BA-Za-z0-9%5D%5BA-Za-z0-9_.-%5D%2A%24) |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_backend_version"></a>1.1.28.1.3.1.1.2.1.3. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document > backend > version</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

**Description:** Backend implementation version.

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_backend_plugins"></a>1.1.28.1.3.1.1.2.1.4. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document > backend > plugins</strong>  

</summary>
<blockquote>

|              |                   |
| ------------ | ----------------- |
| **Type**     | `array of object` |
| **Required** | No                |

|                      | Array restrictions |
| -------------------- | ------------------ |
| **Min items**        | N/A                |
| **Max items**        | N/A                |
| **Items unicity**    | False              |
| **Additional items** | False              |
| **Tuple validation** | See below          |

| Each item of this array must be                                                                                              | Description |
| ---------------------------------------------------------------------------------------------------------------------------- | ----------- |
| [plugins items](#oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_backend_plugins_items) | -           |

###### <a id="autogenerated_heading_19"></a>1.1.28.1.3.1.1.2.1.4.1. root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document > backend > plugins > plugins items

|                           |             |
| ------------------------- | ----------- |
| **Type**                  | `object`    |
| **Required**              | No          |
| **Additional properties** | Not allowed |

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_backend_plugins_items_id"></a>1.1.28.1.3.1.1.2.1.4.1.1. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document > backend > plugins > plugins items > id</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | Yes      |

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_backend_plugins_items_version"></a>1.1.28.1.3.1.1.2.1.4.1.2. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document > backend > plugins > plugins items > version</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

</blockquote>
</details>

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_portable"></a>1.1.28.1.3.1.1.2.2. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document > portable</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | No      |

**Description:** Machine resources are obtained from the configured backend profile.

Specific value: `true`

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_configuration"></a>1.1.28.1.3.1.1.2.3. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document > configuration</strong>  

</summary>
<blockquote>

**Title:** parameters

|                           |                        |
| ------------------------- | ---------------------- |
| **Type**                  | `object`               |
| **Required**              | Yes                    |
| **Additional properties** | Any type allowed       |
| **Defined in**            | parameters.schema.json |

**Description:** Root parameter tree, published by `describe` as `__backend.configuration`.

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_configuration___extra"></a>1.1.28.1.3.1.1.2.3.1. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document > configuration > __extra</strong>  

</summary>
<blockquote>

|                |               |
| -------------- | ------------- |
| **Type**       | `boolean`     |
| **Required**   | No            |
| **Defined in** | #/$defs/extra |

**Description:** Editor flag for a user-added entry or section; used when editing the tree.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_configuration_additionalProperties"></a>1.1.28.1.3.1.1.2.3.2. Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document > configuration > additionalProperties</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `combining`      |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

<blockquote>

| Any of(Option)                                                                                                                            |
| ----------------------------------------------------------------------------------------------------------------------------------------- |
| [leaf](#oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_configuration_additionalProperties_anyOf_i0) |
| [tree](#oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_configuration_additionalProperties_anyOf_i1) |

<blockquote>

###### <a id="oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_configuration_additionalProperties_anyOf_i0"></a>1.1.28.1.3.1.1.2.3.2.1. Property `root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document > configuration > additionalProperties > anyOf > leaf`

|                           |              |
| ------------------------- | ------------ |
| **Type**                  | `combining`  |
| **Required**              | No           |
| **Additional properties** | Not allowed  |
| **Defined in**            | #/$defs/leaf |

<blockquote>

| Any of(Option)                                                                                                                                       |
| ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| [item 0](#oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_configuration_additionalProperties_anyOf_i0_anyOf_i0) |
| [item 1](#oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_configuration_additionalProperties_anyOf_i0_anyOf_i1) |

<blockquote>

###### <a id="oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_configuration_additionalProperties_anyOf_i0_anyOf_i0"></a>1.1.28.1.3.1.1.2.3.2.1.1. Property `root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document > configuration > additionalProperties > anyOf > item 0 > anyOf > item 0`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_20"></a>1.1.28.1.3.1.1.2.3.2.1.1.1. The following properties are required
* editor

</blockquote>
<blockquote>

###### <a id="oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_configuration_additionalProperties_anyOf_i0_anyOf_i1"></a>1.1.28.1.3.1.1.2.3.2.1.2. Property `root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document > configuration > additionalProperties > anyOf > item 0 > anyOf > item 1`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_21"></a>1.1.28.1.3.1.1.2.3.2.1.2.1. The following properties are required
* pattern
* pattern_description

</blockquote>

</blockquote>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_configuration_additionalProperties_anyOf_i0_value"></a>1.1.28.1.3.1.1.2.3.2.1.3. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document > configuration > additionalProperties > anyOf > item 0 > value</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | Yes      |

**Description:** Current string value sent to the backend.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_configuration_additionalProperties_anyOf_i0_default_value"></a>1.1.28.1.3.1.1.2.3.2.1.4. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document > configuration > additionalProperties > anyOf > item 0 > default_value</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | Yes      |

**Description:** The default the native program declares for this entry. Informational: clients display it and keep it unchanged when writing; `value` is what the program reads.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_configuration_additionalProperties_anyOf_i0_documentation"></a>1.1.28.1.3.1.1.2.3.2.1.5. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document > configuration > additionalProperties > anyOf > item 0 > documentation</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | Yes      |

**Description:** Help displayed for the field.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_configuration_additionalProperties_anyOf_i0_editor"></a>1.1.28.1.3.1.1.2.3.2.1.6. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document > configuration > additionalProperties > anyOf > item 0 > editor</strong>  

</summary>
<blockquote>

|                           |             |
| ------------------------- | ----------- |
| **Type**                  | `object`    |
| **Required**              | No          |
| **Additional properties** | Not allowed |

**Description:** Machine-readable control for the string value. Type IDs used for connections are independent.

###### <a id="autogenerated_heading_22"></a>1.1.28.1.3.1.1.2.3.2.1.6.1. If (kind = "selection")

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_23"></a>1.1.28.1.3.1.1.2.3.2.1.6.1.1. The following properties are required
* choices

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_configuration_additionalProperties_anyOf_i0_editor_kind"></a>1.1.28.1.3.1.1.2.3.2.1.6.2. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document > configuration > additionalProperties > anyOf > item 0 > editor > kind</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | Yes      |

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_configuration_additionalProperties_anyOf_i0_editor_choices"></a>1.1.28.1.3.1.1.2.3.2.1.6.3. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document > configuration > additionalProperties > anyOf > item 0 > editor > choices</strong>  

</summary>
<blockquote>

|              |                   |
| ------------ | ----------------- |
| **Type**     | `array of string` |
| **Required** | No                |

|                      | Array restrictions |
| -------------------- | ------------------ |
| **Min items**        | 1                  |
| **Max items**        | N/A                |
| **Items unicity**    | True               |
| **Additional items** | False              |
| **Tuple validation** | See below          |

| Each item of this array must be                                                                                                                                         | Description |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| [choices items](#oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_configuration_additionalProperties_anyOf_i0_editor_choices_items) | -           |

###### <a id="autogenerated_heading_24"></a>1.1.28.1.3.1.1.2.3.2.1.6.3.1. root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document > configuration > additionalProperties > anyOf > item 0 > editor > choices > choices items

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_configuration_additionalProperties_anyOf_i0_editor_minimum"></a>1.1.28.1.3.1.1.2.3.2.1.6.4. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document > configuration > additionalProperties > anyOf > item 0 > editor > minimum</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `number` |
| **Required** | No       |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_configuration_additionalProperties_anyOf_i0_editor_maximum"></a>1.1.28.1.3.1.1.2.3.2.1.6.5. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document > configuration > additionalProperties > anyOf > item 0 > editor > maximum</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `number` |
| **Required** | No       |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_configuration_additionalProperties_anyOf_i0_editor_port_type"></a>1.1.28.1.3.1.1.2.3.2.1.6.6. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document > configuration > additionalProperties > anyOf > item 0 > editor > port_type</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_configuration_additionalProperties_anyOf_i0_pattern"></a>1.1.28.1.3.1.1.2.3.2.1.7. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document > configuration > additionalProperties > anyOf > item 0 > pattern</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

**Description:** deal.II pattern description, e.g. `[Integer range 0...10 (inclusive)]`.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_configuration_additionalProperties_anyOf_i0_pattern_description"></a>1.1.28.1.3.1.1.2.3.2.1.8. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document > configuration > additionalProperties > anyOf > item 0 > pattern_description</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_configuration_additionalProperties_anyOf_i0_actions"></a>1.1.28.1.3.1.1.2.3.2.1.9. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document > configuration > additionalProperties > anyOf > item 0 > actions</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_configuration_additionalProperties_anyOf_i0_selection_options"></a>1.1.28.1.3.1.1.2.3.2.1.10. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document > configuration > additionalProperties > anyOf > item 0 > selection_options</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

**Description:** Name of the sibling text parameter containing the pipe-separated choices for this field.

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_configuration_additionalProperties_anyOf_i0___extra"></a>1.1.28.1.3.1.1.2.3.2.1.11. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document > configuration > additionalProperties > anyOf > item 0 > __extra</strong>  

</summary>
<blockquote>

|                        |                                                                                                                        |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| **Type**               | `boolean`                                                                                                              |
| **Required**           | No                                                                                                                     |
| **Same definition as** | [__extra](#oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_configuration___extra) |

**Description:** Editor flag for a user-added entry or section; used when editing the tree.

</blockquote>
</details>

</blockquote>
<blockquote>

###### <a id="oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_configuration_additionalProperties_anyOf_i1"></a>1.1.28.1.3.1.1.2.3.2.2. Property `root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document > configuration > additionalProperties > anyOf > tree`

|                           |                                                                                                                                                                                 |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Type**                  | `object`                                                                                                                                                                        |
| **Required**              | No                                                                                                                                                                              |
| **Additional properties** | [Each additional property must conform to the schema](#oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_configuration_additionalProperties) |
| **Same definition as**    | [configuration](#oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_configuration)                                                            |

</blockquote>

</blockquote>

</blockquote>
</details>

</blockquote>
</details>

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_digest"></a>1.1.28.1.3.1.1.3. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > digest</strong>  

</summary>
<blockquote>

|                |                                          |
| -------------- | ---------------------------------------- |
| **Type**       | `string`                                 |
| **Required**   | No                                       |
| **Defined in** | common.schema.json#/$defs/registryDigest |

**Description:** SHA-256 digest. Protocol v1 hashes the RFC 8785 canonical JSON representation.

| Restrictions                      |                                                                                                     |
| --------------------------------- | --------------------------------------------------------------------------------------------------- |
| **Must match regular expression** | ```^sha256:[0-9a-f]{64}$``` [Test](https://regex101.com/?regex=%5Esha256%3A%5B0-9a-f%5D%7B64%7D%24) |

</blockquote>
</details>

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_extensions_additionalProperties"></a>1.1.28.1.3.2. Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > additionalProperties</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

</blockquote>
</details>

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_registry"></a>1.1.28.1.4. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > registry</strong>  

</summary>
<blockquote>

|                        |                                                                                                                           |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| **Type**               | `string`                                                                                                                  |
| **Required**           | Yes                                                                                                                       |
| **Same definition as** | [oneOf_i0_request_network_anyOf_i0_extensions_propertyNames](#oneOf_i0_request_network_anyOf_i0_extensions_propertyNames) |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_backend_configuration"></a>1.1.28.1.5. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > backend_configuration</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `combining`      |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

<blockquote>

| One of(Option)                                                                                 |
| ---------------------------------------------------------------------------------------------- |
| [item 0](#oneOf_i0_request_network_anyOf_i0_backend_configuration_oneOf_i0)                    |
| [Backend settings document](#oneOf_i0_request_network_anyOf_i0_backend_configuration_oneOf_i1) |

<blockquote>

###### <a id="oneOf_i0_request_network_anyOf_i0_backend_configuration_oneOf_i0"></a>1.1.28.1.5.1. Property `root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > backend_configuration > oneOf > item 0`

|                           |             |
| ------------------------- | ----------- |
| **Type**                  | `object`    |
| **Required**              | No          |
| **Additional properties** | Not allowed |

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_backend_configuration_oneOf_i0_path"></a>1.1.28.1.5.1.1. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > backend_configuration > oneOf > item 0 > path</strong>  

</summary>
<blockquote>

|                |                      |
| -------------- | -------------------- |
| **Type**       | `string`             |
| **Required**   | Yes                  |
| **Defined in** | #/$defs/relativeFile |

| Restrictions                      |                                                                                                                                              |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| **Must match regular expression** | ```^(?![/\\]\|[A-Za-z]:)[^\\]+$``` [Test](https://regex101.com/?regex=%5E%28%3F%21%5B%2F%5C%5C%5D%7C%5BA-Za-z%5D%3A%29%5B%5E%5C%5C%5D%2B%24) |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_backend_configuration_oneOf_i0_backend"></a>1.1.28.1.5.1.2. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > backend_configuration > oneOf > item 0 > backend</strong>  

</summary>
<blockquote>

|                           |                                                  |
| ------------------------- | ------------------------------------------------ |
| **Type**                  | `object`                                         |
| **Required**              | Yes                                              |
| **Additional properties** | Any type allowed                                 |
| **Defined in**            | backend-settings.schema.json#/properties/backend |

**Description:** Names a backend and its plugins independently of installation paths.

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_backend_id"></a>1.1.28.1.5.1.2.1. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document > backend > id</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | Yes      |

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_backend_plugin"></a>1.1.28.1.5.1.2.2. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document > backend > plugin</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

| Restrictions                      |                                                                                                                   |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| **Must match regular expression** | ```^[A-Za-z0-9][A-Za-z0-9_.-]*$``` [Test](https://regex101.com/?regex=%5E%5BA-Za-z0-9%5D%5BA-Za-z0-9_.-%5D%2A%24) |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_backend_version"></a>1.1.28.1.5.1.2.3. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document > backend > version</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

**Description:** Backend implementation version.

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_backend_plugins"></a>1.1.28.1.5.1.2.4. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document > backend > plugins</strong>  

</summary>
<blockquote>

|              |                   |
| ------------ | ----------------- |
| **Type**     | `array of object` |
| **Required** | No                |

|                      | Array restrictions |
| -------------------- | ------------------ |
| **Min items**        | N/A                |
| **Max items**        | N/A                |
| **Items unicity**    | False              |
| **Additional items** | False              |
| **Tuple validation** | See below          |

| Each item of this array must be                                                                                              | Description |
| ---------------------------------------------------------------------------------------------------------------------------- | ----------- |
| [plugins items](#oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_backend_plugins_items) | -           |

###### <a id="autogenerated_heading_25"></a>1.1.28.1.5.1.2.4.1. root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document > backend > plugins > plugins items

|                           |             |
| ------------------------- | ----------- |
| **Type**                  | `object`    |
| **Required**              | No          |
| **Additional properties** | Not allowed |

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_backend_plugins_items_id"></a>1.1.28.1.5.1.2.4.1.1. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document > backend > plugins > plugins items > id</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | Yes      |

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_backend_plugins_items_version"></a>1.1.28.1.5.1.2.4.1.2. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document > backend > plugins > plugins items > version</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

</blockquote>
</details>

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_backend_configuration_oneOf_i0_digest"></a>1.1.28.1.5.1.3. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > backend_configuration > oneOf > item 0 > digest</strong>  

</summary>
<blockquote>

|                        |                                                                                               |
| ---------------------- | --------------------------------------------------------------------------------------------- |
| **Type**               | `string`                                                                                      |
| **Required**           | Yes                                                                                           |
| **Same definition as** | [digest](#oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_digest) |

**Description:** SHA-256 digest. Protocol v1 hashes the RFC 8785 canonical JSON representation.

</blockquote>
</details>

</blockquote>
<blockquote>

###### <a id="oneOf_i0_request_network_anyOf_i0_backend_configuration_oneOf_i1"></a>1.1.28.1.5.2. Property `root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > backend_configuration > oneOf > Backend settings document`

**Title:** Backend settings document

|                           |                                                                                                   |
| ------------------------- | ------------------------------------------------------------------------------------------------- |
| **Type**                  | `object`                                                                                          |
| **Required**              | No                                                                                                |
| **Additional properties** | Not allowed                                                                                       |
| **Same definition as**    | [document](#oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document) |

**Description:** A backend settings profile: the identity of the backend it targets and its root parameter tree, such as the file passed as `--configuration CONFIG_FILE`.

</blockquote>

</blockquote>

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_registries"></a>1.1.28.1.6. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > registries</strong>  

</summary>
<blockquote>

|                           |                                                                                                                           |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| **Type**                  | `object`                                                                                                                  |
| **Required**              | Yes                                                                                                                       |
| **Additional properties** | [Each additional property must conform to the schema](#oneOf_i0_request_network_anyOf_i0_registries_additionalProperties) |

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_registries_additionalProperties"></a>1.1.28.1.6.1. Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > registries > additionalProperties</strong>  

</summary>
<blockquote>

|                           |                                                                                                                                                |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| **Type**                  | `object`                                                                                                                                       |
| **Required**              | No                                                                                                                                             |
| **Additional properties** | [Each additional property must conform to the schema](#oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties) |

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties"></a>1.1.28.1.6.1.1. Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > registries > additionalProperties > signature</strong>  

</summary>
<blockquote>

|                           |                   |
| ------------------------- | ----------------- |
| **Type**                  | `object`          |
| **Required**              | No                |
| **Additional properties** | Not allowed       |
| **Defined in**            | #/$defs/signature |

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_dynamic_ports"></a>1.1.28.1.6.1.1.1. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > registries > additionalProperties > additionalProperties > dynamic_ports</strong>  

</summary>
<blockquote>

|                           |                                        |
| ------------------------- | -------------------------------------- |
| **Type**                  | `object`                               |
| **Required**              | No                                     |
| **Additional properties** | Not allowed                            |
| **Defined in**            | common.schema.json#/$defs/dynamicPorts |

**Description:** Per-instance port families offered by this node. An omitted direction cannot be edited.

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_dynamic_ports_inputs"></a>1.1.28.1.6.1.1.1.1. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > registries > additionalProperties > additionalProperties > dynamic_ports > inputs</strong>  

</summary>
<blockquote>

|                           |                           |
| ------------------------- | ------------------------- |
| **Type**                  | `object`                  |
| **Required**              | No                        |
| **Additional properties** | Not allowed               |
| **Defined in**            | #/$defs/dynamicPortFamily |

###### <a id="autogenerated_heading_26"></a>1.1.28.1.6.1.1.1.1.1. If (type = "selection")

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_27"></a>1.1.28.1.6.1.1.1.1.1.1. The following properties are required
* choices

###### <a id="autogenerated_heading_28"></a>1.1.28.1.6.1.1.1.1.2. Else (i.e.  type != "selection")

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `combining`      |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_29"></a>1.1.28.1.6.1.1.1.1.2.1. Must **not** be

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_30"></a>1.1.28.1.6.1.1.1.1.2.1.1. The following properties are required
* choices

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_dynamic_ports_inputs_type"></a>1.1.28.1.6.1.1.1.1.3. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > registries > additionalProperties > additionalProperties > dynamic_ports > inputs > type</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | Yes      |

**Description:** Wire type of each member.

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_dynamic_ports_inputs_label"></a>1.1.28.1.6.1.1.1.1.4. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > registries > additionalProperties > additionalProperties > dynamic_ports > inputs > label</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | Yes      |

**Description:** Display label for members of this family.

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_dynamic_ports_inputs_choices"></a>1.1.28.1.6.1.1.1.1.5. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > registries > additionalProperties > additionalProperties > dynamic_ports > inputs > choices</strong>  

</summary>
<blockquote>

|                |                   |
| -------------- | ----------------- |
| **Type**       | `array of string` |
| **Required**   | No                |
| **Defined in** | #/$defs/choices   |

|                      | Array restrictions |
| -------------------- | ------------------ |
| **Min items**        | 1                  |
| **Max items**        | N/A                |
| **Items unicity**    | True               |
| **Additional items** | False              |
| **Tuple validation** | See below          |

| Each item of this array must be                                                                                                             | Description |
| ------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| [choices items](#oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_dynamic_ports_inputs_choices_items) | -           |

###### <a id="autogenerated_heading_31"></a>1.1.28.1.6.1.1.1.1.5.1. root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > registries > additionalProperties > additionalProperties > dynamic_ports > inputs > choices > choices items

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_dynamic_ports_inputs_min_connections"></a>1.1.28.1.6.1.1.1.1.6. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > registries > additionalProperties > additionalProperties > dynamic_ports > inputs > min_connections</strong>  

</summary>
<blockquote>

|              |           |
| ------------ | --------- |
| **Type**     | `integer` |
| **Required** | No        |

| Restrictions |        |
| ------------ | ------ |
| **Minimum**  | &ge; 0 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_dynamic_ports_inputs_max_connections"></a>1.1.28.1.6.1.1.1.1.7. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > registries > additionalProperties > additionalProperties > dynamic_ports > inputs > max_connections</strong>  

</summary>
<blockquote>

|                |                        |
| -------------- | ---------------------- |
| **Type**       | `integer or null`      |
| **Required**   | No                     |
| **Defined in** | #/$defs/maxConnections |

| Restrictions |                       |
| ------------ | --------------------- |
| **Minimum**  | &ge; 1                |
| **Maximum**  | &le; 9007199254740991 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_dynamic_ports_inputs_actions"></a>1.1.28.1.6.1.1.1.1.8. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > registries > additionalProperties > additionalProperties > dynamic_ports > inputs > actions</strong>  

</summary>
<blockquote>

|              |                             |
| ------------ | --------------------------- |
| **Type**     | `array of enum (of string)` |
| **Required** | No                          |

**Description:** Gear operations supported for this family. Omit to allow all three.

|                      | Array restrictions |
| -------------------- | ------------------ |
| **Min items**        | N/A                |
| **Max items**        | N/A                |
| **Items unicity**    | True               |
| **Additional items** | False              |
| **Tuple validation** | See below          |

| Each item of this array must be                                                                                                             | Description |
| ------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| [actions items](#oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_dynamic_ports_inputs_actions_items) | -           |

###### <a id="autogenerated_heading_32"></a>1.1.28.1.6.1.1.1.1.8.1. root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > registries > additionalProperties > additionalProperties > dynamic_ports > inputs > actions > actions items

|              |                    |
| ------------ | ------------------ |
| **Type**     | `enum (of string)` |
| **Required** | No                 |

Must be one of:
* "add"
* "remove"
* "reorder"

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_dynamic_ports_inputs_binding"></a>1.1.28.1.6.1.1.1.1.9. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > registries > additionalProperties > additionalProperties > dynamic_ports > inputs > binding</strong>  

</summary>
<blockquote>

|              |                    |
| ------------ | ------------------ |
| **Type**     | `enum (of string)` |
| **Required** | Yes                |

**Description:** Determines how an instance saves this family. See [Optional ports on a placed node](../workflow-contract-v1.md#optional-ports-on-a-placed-node).

Must be one of:
* "path"
* "alias"
* "name"

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_dynamic_ports_inputs_replace"></a>1.1.28.1.6.1.1.1.1.10. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > registries > additionalProperties > additionalProperties > dynamic_ports > inputs > replace</strong>  

</summary>
<blockquote>

|                |                   |
| -------------- | ----------------- |
| **Type**       | `array of string` |
| **Required**   | No                |
| **Defined in** | #/$defs/typeList  |

**Description:** Static port IDs superseded when instance ports are present.

|                      | Array restrictions |
| -------------------- | ------------------ |
| **Min items**        | N/A                |
| **Max items**        | N/A                |
| **Items unicity**    | True               |
| **Additional items** | False              |
| **Tuple validation** | See below          |

| Each item of this array must be                                                                                                             | Description |
| ------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| [replace items](#oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_dynamic_ports_inputs_replace_items) | -           |

###### <a id="autogenerated_heading_33"></a>1.1.28.1.6.1.1.1.1.10.1. root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > registries > additionalProperties > additionalProperties > dynamic_ports > inputs > replace > replace items

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_dynamic_ports_outputs"></a>1.1.28.1.6.1.1.1.2. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > registries > additionalProperties > additionalProperties > dynamic_ports > outputs</strong>  

</summary>
<blockquote>

|                           |                                                                                                                        |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| **Type**                  | `object`                                                                                                               |
| **Required**              | No                                                                                                                     |
| **Additional properties** | Not allowed                                                                                                            |
| **Same definition as**    | [inputs](#oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_dynamic_ports_inputs) |

</blockquote>
</details>

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_file_inputs"></a>1.1.28.1.6.1.1.2. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > registries > additionalProperties > additionalProperties > file_inputs</strong>  

</summary>
<blockquote>

|                |                                               |
| -------------- | --------------------------------------------- |
| **Type**       | `array`                                       |
| **Required**   | No                                            |
| **Defined in** | #/$defs/registeredNode/properties/file_inputs |

**Description:** Ordered file roles. port_id identifies the endpoint independently of position.

|                      | Array restrictions |
| -------------------- | ------------------ |
| **Min items**        | N/A                |
| **Max items**        | N/A                |
| **Items unicity**    | True               |
| **Additional items** | False              |
| **Tuple validation** | See below          |

| Each item of this array must be                                                                                                | Description |
| ------------------------------------------------------------------------------------------------------------------------------ | ----------- |
| [file_inputs items](#oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_file_inputs_items) | -           |

###### <a id="autogenerated_heading_34"></a>1.1.28.1.6.1.1.2.1. root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > registries > additionalProperties > additionalProperties > file_inputs > file_inputs items

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `combining`      |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

<blockquote>

| One of(Option)                                                                                                                   |
| -------------------------------------------------------------------------------------------------------------------------------- |
| [identifier](#oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_file_inputs_items_oneOf_i0) |
| [item 1](#oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_file_inputs_items_oneOf_i1)     |
| [item 2](#oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_file_inputs_items_oneOf_i2)     |

<blockquote>

###### <a id="oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_file_inputs_items_oneOf_i0"></a>1.1.28.1.6.1.1.2.1.1. Property `root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > registries > additionalProperties > additionalProperties > file_inputs > file_inputs items > oneOf > identifier`

|                        |                                                                                                                           |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| **Type**               | `string`                                                                                                                  |
| **Required**           | No                                                                                                                        |
| **Same definition as** | [oneOf_i0_request_network_anyOf_i0_extensions_propertyNames](#oneOf_i0_request_network_anyOf_i0_extensions_propertyNames) |

</blockquote>
<blockquote>

###### <a id="oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_file_inputs_items_oneOf_i1"></a>1.1.28.1.6.1.1.2.1.2. Property `root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > registries > additionalProperties > additionalProperties > file_inputs > file_inputs items > oneOf > item 1`

|                           |             |
| ------------------------- | ----------- |
| **Type**                  | `object`    |
| **Required**              | No          |
| **Additional properties** | Not allowed |

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_file_inputs_items_oneOf_i1_id"></a>1.1.28.1.6.1.1.2.1.2.1. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > registries > additionalProperties > additionalProperties > file_inputs > file_inputs items > oneOf > item 1 > id</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | Yes      |

| Restrictions                      |                                                                                                           |
| --------------------------------- | --------------------------------------------------------------------------------------------------------- |
| **Must match regular expression** | ```^[A-Za-z_][A-Za-z0-9_]*$``` [Test](https://regex101.com/?regex=%5E%5BA-Za-z_%5D%5BA-Za-z0-9_%5D%2A%24) |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_file_inputs_items_oneOf_i1_port_id"></a>1.1.28.1.6.1.1.2.1.2.2. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > registries > additionalProperties > additionalProperties > file_inputs > file_inputs items > oneOf > item 1 > port_id</strong>  

</summary>
<blockquote>

|                        |                                                                                                                           |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| **Type**               | `string`                                                                                                                  |
| **Required**           | No                                                                                                                        |
| **Same definition as** | [oneOf_i0_request_network_anyOf_i0_extensions_propertyNames](#oneOf_i0_request_network_anyOf_i0_extensions_propertyNames) |

</blockquote>
</details>

</blockquote>
<blockquote>

###### <a id="oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_file_inputs_items_oneOf_i2"></a>1.1.28.1.6.1.1.2.1.3. Property `root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > registries > additionalProperties > additionalProperties > file_inputs > file_inputs items > oneOf > item 2`

|                           |             |
| ------------------------- | ----------- |
| **Type**                  | `object`    |
| **Required**              | No          |
| **Additional properties** | Not allowed |

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_file_inputs_items_oneOf_i2_path"></a>1.1.28.1.6.1.1.2.1.3.1. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > registries > additionalProperties > additionalProperties > file_inputs > file_inputs items > oneOf > item 2 > path</strong>  

</summary>
<blockquote>

|                        |                                                                                                                           |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| **Type**               | `string`                                                                                                                  |
| **Required**           | Yes                                                                                                                       |
| **Same definition as** | [oneOf_i0_request_network_anyOf_i0_extensions_propertyNames](#oneOf_i0_request_network_anyOf_i0_extensions_propertyNames) |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_file_inputs_items_oneOf_i2_port_id"></a>1.1.28.1.6.1.1.2.1.3.2. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > registries > additionalProperties > additionalProperties > file_inputs > file_inputs items > oneOf > item 2 > port_id</strong>  

</summary>
<blockquote>

|                        |                                                                                                                           |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| **Type**               | `string`                                                                                                                  |
| **Required**           | Yes                                                                                                                       |
| **Same definition as** | [oneOf_i0_request_network_anyOf_i0_extensions_propertyNames](#oneOf_i0_request_network_anyOf_i0_extensions_propertyNames) |

</blockquote>
</details>

</blockquote>

</blockquote>

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_file_outputs"></a>1.1.28.1.6.1.1.3. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > registries > additionalProperties > additionalProperties > file_outputs</strong>  

</summary>
<blockquote>

|                        |                                                                                                                    |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------ |
| **Type**               | `array`                                                                                                            |
| **Required**           | No                                                                                                                 |
| **Same definition as** | [file_inputs](#oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_file_inputs) |

**Description:** Ordered file roles. port_id identifies the endpoint independently of position.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_inputs"></a>1.1.28.1.6.1.1.4. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > registries > additionalProperties > additionalProperties > inputs</strong>  

</summary>
<blockquote>

|                           |                                                                                                                                                                            |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Type**                  | `object`                                                                                                                                                                   |
| **Required**              | Yes                                                                                                                                                                        |
| **Additional properties** | [Each additional property must conform to the schema](#oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_inputs_additionalProperties) |

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_inputs_additionalProperties"></a>1.1.28.1.6.1.1.4.1. Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > registries > additionalProperties > additionalProperties > inputs > port</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |
| **Defined in**            | #/$defs/port     |

###### <a id="autogenerated_heading_35"></a>1.1.28.1.6.1.1.4.1.1. If (type = "selection")

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_36"></a>1.1.28.1.6.1.1.4.1.1.1. The following properties are required
* choices

###### <a id="autogenerated_heading_37"></a>1.1.28.1.6.1.1.4.1.2. Else (i.e.  type != "selection")

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `combining`      |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_38"></a>1.1.28.1.6.1.1.4.1.2.1. Must **not** be

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_39"></a>1.1.28.1.6.1.1.4.1.2.1.1. The following properties are required
* choices

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_inputs_additionalProperties_name"></a>1.1.28.1.6.1.1.4.1.3. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > registries > additionalProperties > additionalProperties > inputs > additionalProperties > name</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | Yes      |

**Description:** Label shown on the canvas. Edges address the stable key in the port map.

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_inputs_additionalProperties_type"></a>1.1.28.1.6.1.1.4.1.4. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > registries > additionalProperties > additionalProperties > inputs > additionalProperties > type</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | Yes      |

**Description:** Opaque port type ID, interpreted using the matching mode of this registry scope.

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_inputs_additionalProperties_choices"></a>1.1.28.1.6.1.1.4.1.5. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > registries > additionalProperties > additionalProperties > inputs > additionalProperties > choices</strong>  

</summary>
<blockquote>

|                        |                                                                                                                                 |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| **Type**               | `array of string`                                                                                                               |
| **Required**           | No                                                                                                                              |
| **Same definition as** | [choices](#oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_dynamic_ports_inputs_choices) |

**Description:** Values available on a selection endpoint.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_inputs_additionalProperties_max_connections"></a>1.1.28.1.6.1.1.4.1.6. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > registries > additionalProperties > additionalProperties > inputs > additionalProperties > max_connections</strong>  

</summary>
<blockquote>

|                        |                                                                                                                                                 |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| **Type**               | `integer or null`                                                                                                                               |
| **Required**           | No                                                                                                                                              |
| **Same definition as** | [max_connections](#oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_dynamic_ports_inputs_max_connections) |

**Description:** Maximum simultaneous connections. Defaults to one for inputs and unlimited for outputs.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_inputs_additionalProperties_min_connections"></a>1.1.28.1.6.1.1.4.1.7. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > registries > additionalProperties > additionalProperties > inputs > additionalProperties > min_connections</strong>  

</summary>
<blockquote>

|              |           |
| ------------ | --------- |
| **Type**     | `integer` |
| **Required** | No        |

**Description:** Minimum connections required for validation. Defaults to zero.

| Restrictions |        |
| ------------ | ------ |
| **Minimum**  | &ge; 0 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_inputs_additionalProperties_runtime_value"></a>1.1.28.1.6.1.1.4.1.8. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > registries > additionalProperties > additionalProperties > inputs > additionalProperties > runtime_value</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | No      |

**Description:** The producing stage supplies this output during execution.

Specific value: `true`

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_inputs_additionalProperties_runtime_input"></a>1.1.28.1.6.1.1.4.1.9. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > registries > additionalProperties > additionalProperties > inputs > additionalProperties > runtime_input</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | No      |

Specific value: `true`

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_inputs_additionalProperties_file_path"></a>1.1.28.1.6.1.1.4.1.10. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > registries > additionalProperties > additionalProperties > inputs > additionalProperties > file_path</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

**Description:** Path declared by this File port. Editors may use it when placing a connected File node.

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_inputs_additionalProperties_configuration_path"></a>1.1.28.1.6.1.1.4.1.11. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > registries > additionalProperties > additionalProperties > inputs > additionalProperties > configuration_path</strong>  

</summary>
<blockquote>

|              |                   |
| ------------ | ----------------- |
| **Type**     | `array of string` |
| **Required** | No                |

**Description:** Configuration leaf supplying or receiving the value at this endpoint. An input with a configuration path is optional: the leaf is its value while it is unconnected.

|                      | Array restrictions |
| -------------------- | ------------------ |
| **Min items**        | 1                  |
| **Max items**        | N/A                |
| **Items unicity**    | False              |
| **Additional items** | False              |
| **Tuple validation** | See below          |

| Each item of this array must be                                                                                                                                          | Description |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------- |
| [configuration_path items](#oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_inputs_additionalProperties_configuration_path_items) | -           |

###### <a id="autogenerated_heading_40"></a>1.1.28.1.6.1.1.4.1.11.1. root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > registries > additionalProperties > additionalProperties > inputs > additionalProperties > configuration_path > configuration_path items

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_inputs_additionalProperties_bases"></a>1.1.28.1.6.1.1.4.1.12. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > registries > additionalProperties > additionalProperties > inputs > additionalProperties > bases</strong>  

</summary>
<blockquote>

|                        |                                                                                                                                 |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| **Type**               | `array of string`                                                                                                               |
| **Required**           | No                                                                                                                              |
| **Same definition as** | [replace](#oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_dynamic_ports_inputs_replace) |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_inputs_additionalProperties_passthrough_input"></a>1.1.28.1.6.1.1.4.1.13. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > registries > additionalProperties > additionalProperties > inputs > additionalProperties > passthrough_input</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

**Description:** Input port ID corresponding to this output on a pass-through node.

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

</blockquote>
</details>

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_outputs"></a>1.1.28.1.6.1.1.5. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > registries > additionalProperties > additionalProperties > outputs</strong>  

</summary>
<blockquote>

|                           |                                                                                                                                                                             |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Type**                  | `object`                                                                                                                                                                    |
| **Required**              | Yes                                                                                                                                                                         |
| **Additional properties** | [Each additional property must conform to the schema](#oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_outputs_additionalProperties) |

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_outputs_additionalProperties"></a>1.1.28.1.6.1.1.5.1. Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > registries > additionalProperties > additionalProperties > outputs > port</strong>  

</summary>
<blockquote>

|                           |                                                                                                                                   |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| **Type**                  | `object`                                                                                                                          |
| **Required**              | No                                                                                                                                |
| **Additional properties** | Any type allowed                                                                                                                  |
| **Same definition as**    | [publicPort](#oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_inputs_additionalProperties) |

</blockquote>
</details>

</blockquote>
</details>

</blockquote>
</details>

</blockquote>
</details>

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow"></a>1.1.28.1.7. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow</strong>  

</summary>
<blockquote>

|                           |               |
| ------------------------- | ------------- |
| **Type**                  | `object`      |
| **Required**              | Yes           |
| **Additional properties** | Not allowed   |
| **Defined in**            | #/$defs/graph |

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes"></a>1.1.28.1.7.1. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes</strong>  

</summary>
<blockquote>

|                           |                                                                                                                               |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| **Type**                  | `object`                                                                                                                      |
| **Required**              | Yes                                                                                                                           |
| **Additional properties** | [Each additional property must conform to the schema](#oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties) |

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties"></a>1.1.28.1.7.1.1. Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > node</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `combining`      |
| **Required**              | No               |
| **Additional properties** | Any type allowed |
| **Defined in**            | #/$defs/node     |

<blockquote>

| One of(Option)                                                                                    |
| ------------------------------------------------------------------------------------------------- |
| [registeredNode](#oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i0) |
| [group](#oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i1)          |
| [delegatedStage](#oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i2) |

<blockquote>

###### <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i0"></a>1.1.28.1.7.1.1.1. Property `root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > registeredNode`

|                           |                        |
| ------------------------- | ---------------------- |
| **Type**                  | `object`               |
| **Required**              | No                     |
| **Additional properties** | Not allowed            |
| **Defined in**            | #/$defs/registeredNode |

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i0_kind"></a>1.1.28.1.7.1.1.1.1. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 0 > kind</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | Yes     |

Specific value: `"registered"`

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i0_name"></a>1.1.28.1.7.1.1.1.2. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 0 > name</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i0_position"></a>1.1.28.1.7.1.1.1.3. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 0 > position</strong>  

</summary>
<blockquote>

|                           |             |
| ------------------------- | ----------- |
| **Type**                  | `object`    |
| **Required**              | No          |
| **Additional properties** | Not allowed |

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i0_position_x"></a>1.1.28.1.7.1.1.1.3.1. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 0 > position > x</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `number` |
| **Required** | Yes      |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i0_position_y"></a>1.1.28.1.7.1.1.1.3.2. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 0 > position > y</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `number` |
| **Required** | Yes      |

</blockquote>
</details>

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i0_type"></a>1.1.28.1.7.1.1.1.4. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 0 > type</strong>  

</summary>
<blockquote>

|                        |                                                                                                                           |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| **Type**               | `string`                                                                                                                  |
| **Required**           | Yes                                                                                                                       |
| **Same definition as** | [oneOf_i0_request_network_anyOf_i0_extensions_propertyNames](#oneOf_i0_request_network_anyOf_i0_extensions_propertyNames) |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i0_configuration"></a>1.1.28.1.7.1.1.1.5. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 0 > configuration</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

**Description:** Explicit instance settings retained in the saved graph.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i0_run_when"></a>1.1.28.1.7.1.1.1.6. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 0 > run_when</strong>  

</summary>
<blockquote>

|                           |             |
| ------------------------- | ----------- |
| **Type**                  | `object`    |
| **Required**              | No          |
| **Additional properties** | Not allowed |

**Description:** Run this stage when its effective configuration leaf equals the specified string.

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i0_run_when_path"></a>1.1.28.1.7.1.1.1.6.1. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 0 > run_when > path</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `array` |
| **Required** | Yes     |

|                      | Array restrictions |
| -------------------- | ------------------ |
| **Min items**        | 1                  |
| **Max items**        | N/A                |
| **Items unicity**    | False              |
| **Additional items** | False              |
| **Tuple validation** | See below          |

| Each item of this array must be                                                                                   | Description |
| ----------------------------------------------------------------------------------------------------------------- | ----------- |
| [identifier](#oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i0_run_when_path_items) | -           |

###### <a id="autogenerated_heading_41"></a>1.1.28.1.7.1.1.1.6.1.1. root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 0 > run_when > path > identifier

|                        |                                                                                                                           |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| **Type**               | `string`                                                                                                                  |
| **Required**           | No                                                                                                                        |
| **Same definition as** | [oneOf_i0_request_network_anyOf_i0_extensions_propertyNames](#oneOf_i0_request_network_anyOf_i0_extensions_propertyNames) |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i0_run_when_equals"></a>1.1.28.1.7.1.1.1.6.2. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 0 > run_when > equals</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | Yes      |

</blockquote>
</details>

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i0_instance_ports"></a>1.1.28.1.7.1.1.1.7. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 0 > instance_ports</strong>  

</summary>
<blockquote>

|                           |             |
| ------------------------- | ----------- |
| **Type**                  | `object`    |
| **Required**              | No          |
| **Additional properties** | Not allowed |

**Description:** Named ports owned by this instance. Empty direction lists are equivalent to omission.

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i0_instance_ports_inputs"></a>1.1.28.1.7.1.1.1.7.1. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 0 > instance_ports > inputs</strong>  

</summary>
<blockquote>

|                |                            |
| -------------- | -------------------------- |
| **Type**       | `array of object`          |
| **Required**   | No                         |
| **Defined in** | #/$defs/namedInstancePorts |

|                      | Array restrictions |
| -------------------- | ------------------ |
| **Min items**        | N/A                |
| **Max items**        | N/A                |
| **Items unicity**    | False              |
| **Additional items** | False              |
| **Tuple validation** | See below          |

| Each item of this array must be                                                                                             | Description |
| --------------------------------------------------------------------------------------------------------------------------- | ----------- |
| [inputs items](#oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i0_instance_ports_inputs_items) | -           |

###### <a id="autogenerated_heading_42"></a>1.1.28.1.7.1.1.1.7.1.1. root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 0 > instance_ports > inputs > inputs items

|                           |             |
| ------------------------- | ----------- |
| **Type**                  | `object`    |
| **Required**              | No          |
| **Additional properties** | Not allowed |

###### <a id="autogenerated_heading_43"></a>1.1.28.1.7.1.1.1.7.1.1.1. If (type = "selection")

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_44"></a>1.1.28.1.7.1.1.1.7.1.1.1.1. The following properties are required
* choices

###### <a id="autogenerated_heading_45"></a>1.1.28.1.7.1.1.1.7.1.1.2. Else (i.e.  type != "selection")

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `combining`      |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_46"></a>1.1.28.1.7.1.1.1.7.1.1.2.1. Must **not** be

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_47"></a>1.1.28.1.7.1.1.1.7.1.1.2.1.1. The following properties are required
* choices

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i0_instance_ports_inputs_items_port_id"></a>1.1.28.1.7.1.1.1.7.1.1.3. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 0 > instance_ports > inputs > inputs items > port_id</strong>  

</summary>
<blockquote>

|                |                                  |
| -------------- | -------------------------------- |
| **Type**       | `combining`                      |
| **Required**   | Yes                              |
| **Defined in** | #/$defs/endpoint/properties/port |

**Description:** Stable port ID in the endpoint direction.

###### <a id="autogenerated_heading_48"></a>1.1.28.1.7.1.1.1.7.1.1.3.1. Must **not** be

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

| Restrictions                      |                                                                                                          |
| --------------------------------- | -------------------------------------------------------------------------------------------------------- |
| **Must match regular expression** | ```^parameter-(input\|output)-``` [Test](https://regex101.com/?regex=%5Eparameter-%28input%7Coutput%29-) |

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i0_instance_ports_inputs_items_name"></a>1.1.28.1.7.1.1.1.7.1.1.4. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 0 > instance_ports > inputs > inputs items > name</strong>  

</summary>
<blockquote>

|                        |                                                                                                                           |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| **Type**               | `string`                                                                                                                  |
| **Required**           | Yes                                                                                                                       |
| **Same definition as** | [oneOf_i0_request_network_anyOf_i0_extensions_propertyNames](#oneOf_i0_request_network_anyOf_i0_extensions_propertyNames) |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i0_instance_ports_inputs_items_type"></a>1.1.28.1.7.1.1.1.7.1.1.5. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 0 > instance_ports > inputs > inputs items > type</strong>  

</summary>
<blockquote>

|                        |                                                                                                                           |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| **Type**               | `string`                                                                                                                  |
| **Required**           | Yes                                                                                                                       |
| **Same definition as** | [oneOf_i0_request_network_anyOf_i0_extensions_propertyNames](#oneOf_i0_request_network_anyOf_i0_extensions_propertyNames) |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i0_instance_ports_inputs_items_configuration_path"></a>1.1.28.1.7.1.1.1.7.1.1.6. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 0 > instance_ports > inputs > inputs items > configuration_path</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `array` |
| **Required** | No      |

**Description:** Section names followed by the configuration leaf. Omit only for a member of a declared dynamic port family.

|                      | Array restrictions |
| -------------------- | ------------------ |
| **Min items**        | 1                  |
| **Max items**        | N/A                |
| **Items unicity**    | False              |
| **Additional items** | False              |
| **Tuple validation** | See below          |

| Each item of this array must be                                                                                                                    | Description |
| -------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| [identifier](#oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i0_instance_ports_inputs_items_configuration_path_items) | -           |

###### <a id="autogenerated_heading_49"></a>1.1.28.1.7.1.1.1.7.1.1.6.1. root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 0 > instance_ports > inputs > inputs items > configuration_path > identifier

|                        |                                                                                                                           |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| **Type**               | `string`                                                                                                                  |
| **Required**           | No                                                                                                                        |
| **Same definition as** | [oneOf_i0_request_network_anyOf_i0_extensions_propertyNames](#oneOf_i0_request_network_anyOf_i0_extensions_propertyNames) |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i0_instance_ports_inputs_items_choices"></a>1.1.28.1.7.1.1.1.7.1.1.7. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 0 > instance_ports > inputs > inputs items > choices</strong>  

</summary>
<blockquote>

|                        |                                                                                                                                 |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| **Type**               | `array of string`                                                                                                               |
| **Required**           | No                                                                                                                              |
| **Same definition as** | [choices](#oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_dynamic_ports_inputs_choices) |

</blockquote>
</details>

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i0_instance_ports_outputs"></a>1.1.28.1.7.1.1.1.7.2. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 0 > instance_ports > outputs</strong>  

</summary>
<blockquote>

|                        |                                                                                                                 |
| ---------------------- | --------------------------------------------------------------------------------------------------------------- |
| **Type**               | `array of object`                                                                                               |
| **Required**           | No                                                                                                              |
| **Same definition as** | [inputs](#oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i0_instance_ports_inputs) |

</blockquote>
</details>

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i0_file_inputs"></a>1.1.28.1.7.1.1.1.8. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 0 > file_inputs</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `array` |
| **Required** | No      |

**Description:** Ordered file roles. port_id identifies the endpoint independently of position.

|                      | Array restrictions |
| -------------------- | ------------------ |
| **Min items**        | N/A                |
| **Max items**        | N/A                |
| **Items unicity**    | True               |
| **Additional items** | False              |
| **Tuple validation** | See below          |

| Each item of this array must be                                                                                        | Description |
| ---------------------------------------------------------------------------------------------------------------------- | ----------- |
| [file_inputs items](#oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i0_file_inputs_items) | -           |

###### <a id="autogenerated_heading_50"></a>1.1.28.1.7.1.1.1.8.1. root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 0 > file_inputs > file_inputs items

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `combining`      |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

<blockquote>

| One of(Option)                                                                                                           |
| ------------------------------------------------------------------------------------------------------------------------ |
| [identifier](#oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i0_file_inputs_items_oneOf_i0) |
| [item 1](#oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i0_file_inputs_items_oneOf_i1)     |
| [item 2](#oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i0_file_inputs_items_oneOf_i2)     |

<blockquote>

###### <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i0_file_inputs_items_oneOf_i0"></a>1.1.28.1.7.1.1.1.8.1.1. Property `root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 0 > file_inputs > file_inputs items > oneOf > identifier`

|                        |                                                                                                                           |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| **Type**               | `string`                                                                                                                  |
| **Required**           | No                                                                                                                        |
| **Same definition as** | [oneOf_i0_request_network_anyOf_i0_extensions_propertyNames](#oneOf_i0_request_network_anyOf_i0_extensions_propertyNames) |

</blockquote>
<blockquote>

###### <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i0_file_inputs_items_oneOf_i1"></a>1.1.28.1.7.1.1.1.8.1.2. Property `root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 0 > file_inputs > file_inputs items > oneOf > item 1`

|                           |             |
| ------------------------- | ----------- |
| **Type**                  | `object`    |
| **Required**              | No          |
| **Additional properties** | Not allowed |

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i0_file_inputs_items_oneOf_i1_id"></a>1.1.28.1.7.1.1.1.8.1.2.1. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 0 > file_inputs > file_inputs items > oneOf > item 1 > id</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | Yes      |

| Restrictions                      |                                                                                                           |
| --------------------------------- | --------------------------------------------------------------------------------------------------------- |
| **Must match regular expression** | ```^[A-Za-z_][A-Za-z0-9_]*$``` [Test](https://regex101.com/?regex=%5E%5BA-Za-z_%5D%5BA-Za-z0-9_%5D%2A%24) |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i0_file_inputs_items_oneOf_i1_port_id"></a>1.1.28.1.7.1.1.1.8.1.2.2. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 0 > file_inputs > file_inputs items > oneOf > item 1 > port_id</strong>  

</summary>
<blockquote>

|                        |                                                                                                                           |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| **Type**               | `string`                                                                                                                  |
| **Required**           | No                                                                                                                        |
| **Same definition as** | [oneOf_i0_request_network_anyOf_i0_extensions_propertyNames](#oneOf_i0_request_network_anyOf_i0_extensions_propertyNames) |

</blockquote>
</details>

</blockquote>
<blockquote>

###### <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i0_file_inputs_items_oneOf_i2"></a>1.1.28.1.7.1.1.1.8.1.3. Property `root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 0 > file_inputs > file_inputs items > oneOf > item 2`

|                           |             |
| ------------------------- | ----------- |
| **Type**                  | `object`    |
| **Required**              | No          |
| **Additional properties** | Not allowed |

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i0_file_inputs_items_oneOf_i2_path"></a>1.1.28.1.7.1.1.1.8.1.3.1. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 0 > file_inputs > file_inputs items > oneOf > item 2 > path</strong>  

</summary>
<blockquote>

|                        |                                                                                                                           |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| **Type**               | `string`                                                                                                                  |
| **Required**           | Yes                                                                                                                       |
| **Same definition as** | [oneOf_i0_request_network_anyOf_i0_extensions_propertyNames](#oneOf_i0_request_network_anyOf_i0_extensions_propertyNames) |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i0_file_inputs_items_oneOf_i2_port_id"></a>1.1.28.1.7.1.1.1.8.1.3.2. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 0 > file_inputs > file_inputs items > oneOf > item 2 > port_id</strong>  

</summary>
<blockquote>

|                        |                                                                                                                           |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| **Type**               | `string`                                                                                                                  |
| **Required**           | Yes                                                                                                                       |
| **Same definition as** | [oneOf_i0_request_network_anyOf_i0_extensions_propertyNames](#oneOf_i0_request_network_anyOf_i0_extensions_propertyNames) |

</blockquote>
</details>

</blockquote>

</blockquote>

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i0_file_outputs"></a>1.1.28.1.7.1.1.1.9. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 0 > file_outputs</strong>  

</summary>
<blockquote>

|                        |                                                                                                                    |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------ |
| **Type**               | `array`                                                                                                            |
| **Required**           | No                                                                                                                 |
| **Same definition as** | [file_inputs](#oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_file_inputs) |

**Description:** Ordered file roles. port_id identifies the endpoint independently of position.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i0_choices"></a>1.1.28.1.7.1.1.1.10. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 0 > choices</strong>  

</summary>
<blockquote>

|                        |                                                                                                                                 |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| **Type**               | `array of string`                                                                                                               |
| **Required**           | No                                                                                                                              |
| **Same definition as** | [choices](#oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_dynamic_ports_inputs_choices) |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i0_value"></a>1.1.28.1.7.1.1.1.11. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 0 > value</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `combining`      |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

<blockquote>

| Any of(Option)                                                                                           |
| -------------------------------------------------------------------------------------------------------- |
| [value](#oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i0_value_anyOf_i0)  |
| [item 1](#oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i0_value_anyOf_i1) |

<blockquote>

###### <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i0_value_anyOf_i0"></a>1.1.28.1.7.1.1.1.11.1. Property `root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 0 > value > anyOf > value`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `combining`      |
| **Required**              | No               |
| **Additional properties** | Any type allowed |
| **Defined in**            | #/$defs/value    |

<blockquote>

| One of(Option)                                                                                                    |
| ----------------------------------------------------------------------------------------------------------------- |
| [item 0](#oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i0_value_anyOf_i0_oneOf_i0) |
| [item 1](#oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i0_value_anyOf_i0_oneOf_i1) |
| [item 2](#oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i0_value_anyOf_i0_oneOf_i2) |

<blockquote>

###### <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i0_value_anyOf_i0_oneOf_i0"></a>1.1.28.1.7.1.1.1.11.1.1. Property `root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 0 > value > anyOf > item 0 > oneOf > item 0`

|              |                             |
| ------------ | --------------------------- |
| **Type**     | `boolean, number or string` |
| **Required** | No                          |

</blockquote>
<blockquote>

###### <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i0_value_anyOf_i0_oneOf_i1"></a>1.1.28.1.7.1.1.1.11.1.2. Property `root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 0 > value > anyOf > item 0 > oneOf > item 1`

|              |         |
| ------------ | ------- |
| **Type**     | `array` |
| **Required** | No      |

|                      | Array restrictions |
| -------------------- | ------------------ |
| **Min items**        | N/A                |
| **Max items**        | N/A                |
| **Items unicity**    | False              |
| **Additional items** | False              |
| **Tuple validation** | See below          |

| Each item of this array must be                                                                                        | Description |
| ---------------------------------------------------------------------------------------------------------------------- | ----------- |
| [value](#oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i0_value_anyOf_i0_oneOf_i1_items) | -           |

###### <a id="autogenerated_heading_51"></a>1.1.28.1.7.1.1.1.11.1.2.1. root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 0 > value > anyOf > item 0 > oneOf > item 1 > value

|                           |                                                                                                                                                                                                 |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Type**                  | `combining`                                                                                                                                                                                     |
| **Required**              | No                                                                                                                                                                                              |
| **Additional properties** | Any type allowed                                                                                                                                                                                |
| **Same definition as**    | [oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i0_value_anyOf_i0](#oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i0_value_anyOf_i0) |

</blockquote>
<blockquote>

###### <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i0_value_anyOf_i0_oneOf_i2"></a>1.1.28.1.7.1.1.1.11.1.3. Property `root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 0 > value > anyOf > item 0 > oneOf > item 2`

|                           |                                                                                                                                                                                     |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Type**                  | `object`                                                                                                                                                                            |
| **Required**              | No                                                                                                                                                                                  |
| **Additional properties** | [Each additional property must conform to the schema](#oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i0_value_anyOf_i0_oneOf_i2_additionalProperties) |

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i0_value_anyOf_i0_oneOf_i2_additionalProperties"></a>1.1.28.1.7.1.1.1.11.1.3.1. Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 0 > value > anyOf > item 0 > oneOf > item 2 > value</strong>  

</summary>
<blockquote>

|                           |                                                                                                                                                                                                 |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Type**                  | `combining`                                                                                                                                                                                     |
| **Required**              | No                                                                                                                                                                                              |
| **Additional properties** | Any type allowed                                                                                                                                                                                |
| **Same definition as**    | [oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i0_value_anyOf_i0](#oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i0_value_anyOf_i0) |

</blockquote>
</details>

</blockquote>

</blockquote>

</blockquote>
<blockquote>

###### <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i0_value_anyOf_i1"></a>1.1.28.1.7.1.1.1.11.2. Property `root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 0 > value > anyOf > item 1`

|              |        |
| ------------ | ------ |
| **Type**     | `null` |
| **Required** | No     |

</blockquote>

</blockquote>

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i0_id"></a>1.1.28.1.7.1.1.1.12. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 0 > id</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i0_parameter_resource"></a>1.1.28.1.7.1.1.1.13. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 0 > parameter_resource</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | No      |

**Description:** The literal value identifies a parameter resource owned by the enclosing delegated stage.

Specific value: `true`

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i0_bases"></a>1.1.28.1.7.1.1.1.14. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 0 > bases</strong>  

</summary>
<blockquote>

|              |                   |
| ------------ | ----------------- |
| **Type**     | `array of string` |
| **Required** | No                |

|                      | Array restrictions |
| -------------------- | ------------------ |
| **Min items**        | N/A                |
| **Max items**        | N/A                |
| **Items unicity**    | False              |
| **Additional items** | False              |
| **Tuple validation** | See below          |

| Each item of this array must be                                                                            | Description |
| ---------------------------------------------------------------------------------------------------------- | ----------- |
| [bases items](#oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i0_bases_items) | -           |

###### <a id="autogenerated_heading_52"></a>1.1.28.1.7.1.1.1.14.1. root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 0 > bases > bases items

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

</blockquote>
<blockquote>

###### <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i1"></a>1.1.28.1.7.1.1.2. Property `root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > group`

|                           |               |
| ------------------------- | ------------- |
| **Type**                  | `combining`   |
| **Required**              | No            |
| **Additional properties** | Not allowed   |
| **Defined in**            | #/$defs/group |

<blockquote>

| One of(Option)                                                                                     |
| -------------------------------------------------------------------------------------------------- |
| [item 0](#oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i1_oneOf_i0) |
| [item 1](#oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i1_oneOf_i1) |

<blockquote>

###### <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i1_oneOf_i0"></a>1.1.28.1.7.1.1.2.1. Property `root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 1 > oneOf > item 0`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_53"></a>1.1.28.1.7.1.1.2.1.1. The following properties are required
* workflow

</blockquote>
<blockquote>

###### <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i1_oneOf_i1"></a>1.1.28.1.7.1.1.2.2. Property `root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 1 > oneOf > item 1`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_54"></a>1.1.28.1.7.1.1.2.2.1. The following properties are required
* link

</blockquote>

</blockquote>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i1_kind"></a>1.1.28.1.7.1.1.2.3. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 1 > kind</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | Yes     |

Specific value: `"group"`

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i1_name"></a>1.1.28.1.7.1.1.2.4. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 1 > name</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i1_position"></a>1.1.28.1.7.1.1.2.5. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 1 > position</strong>  

</summary>
<blockquote>

|                           |             |
| ------------------------- | ----------- |
| **Type**                  | `object`    |
| **Required**              | No          |
| **Additional properties** | Not allowed |

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i1_position_x"></a>1.1.28.1.7.1.1.2.5.1. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 1 > position > x</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `number` |
| **Required** | Yes      |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i1_position_y"></a>1.1.28.1.7.1.1.2.5.2. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 1 > position > y</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `number` |
| **Required** | Yes      |

</blockquote>
</details>

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i1_link"></a>1.1.28.1.7.1.1.2.6. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 1 > link</strong>  

</summary>
<blockquote>

|                           |             |
| ------------------------- | ----------- |
| **Type**                  | `object`    |
| **Required**              | No          |
| **Additional properties** | Not allowed |

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i1_link_path"></a>1.1.28.1.7.1.1.2.6.1. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 1 > link > path</strong>  

</summary>
<blockquote>

|                        |                                                                                |
| ---------------------- | ------------------------------------------------------------------------------ |
| **Type**               | `string`                                                                       |
| **Required**           | Yes                                                                            |
| **Same definition as** | [path](#oneOf_i0_request_network_anyOf_i0_backend_configuration_oneOf_i0_path) |

</blockquote>
</details>

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i1_workflow"></a>1.1.28.1.7.1.1.2.7. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 1 > workflow</strong>  

</summary>
<blockquote>

|                           |                                                         |
| ------------------------- | ------------------------------------------------------- |
| **Type**                  | `object`                                                |
| **Required**              | No                                                      |
| **Additional properties** | Not allowed                                             |
| **Same definition as**    | [workflow](#oneOf_i0_request_network_anyOf_i0_workflow) |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i1_inputs"></a>1.1.28.1.7.1.1.2.8. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 1 > inputs</strong>  

</summary>
<blockquote>

|                           |                                                                                                                                                                    |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Type**                  | `object`                                                                                                                                                           |
| **Required**              | Yes                                                                                                                                                                |
| **Additional properties** | [Each additional property must conform to the schema](#oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i1_inputs_additionalProperties) |

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i1_inputs_additionalProperties"></a>1.1.28.1.7.1.1.2.8.1. Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 1 > inputs > endpoint</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Not allowed      |
| **Defined in**            | #/$defs/endpoint |

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i1_inputs_additionalProperties_node"></a>1.1.28.1.7.1.1.2.8.1.1. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 1 > inputs > additionalProperties > node</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | Yes      |

**Description:** Sibling-unique logical node ID in this graph.

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i1_inputs_additionalProperties_port"></a>1.1.28.1.7.1.1.2.8.1.2. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 1 > inputs > additionalProperties > port</strong>  

</summary>
<blockquote>

|              |             |
| ------------ | ----------- |
| **Type**     | `combining` |
| **Required** | Yes         |

**Description:** Stable port ID in the endpoint direction.

###### <a id="autogenerated_heading_55"></a>1.1.28.1.7.1.1.2.8.1.2.1. Must **not** be

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

| Restrictions                      |                                                                                                          |
| --------------------------------- | -------------------------------------------------------------------------------------------------------- |
| **Must match regular expression** | ```^parameter-(input\|output)-``` [Test](https://regex101.com/?regex=%5Eparameter-%28input%7Coutput%29-) |

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

</blockquote>
</details>

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i1_outputs"></a>1.1.28.1.7.1.1.2.9. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 1 > outputs</strong>  

</summary>
<blockquote>

|                           |                                                                                                                                                                     |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Type**                  | `object`                                                                                                                                                            |
| **Required**              | Yes                                                                                                                                                                 |
| **Additional properties** | [Each additional property must conform to the schema](#oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i1_outputs_additionalProperties) |

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i1_outputs_additionalProperties"></a>1.1.28.1.7.1.1.2.9.1. Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 1 > outputs > endpoint</strong>  

</summary>
<blockquote>

|                           |                                                                                                                                                                                                                           |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Type**                  | `object`                                                                                                                                                                                                                  |
| **Required**              | No                                                                                                                                                                                                                        |
| **Additional properties** | Not allowed                                                                                                                                                                                                               |
| **Same definition as**    | [oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i1_inputs_additionalProperties](#oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i1_inputs_additionalProperties) |

</blockquote>
</details>

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i1_id"></a>1.1.28.1.7.1.1.2.10. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 1 > id</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i1_bases"></a>1.1.28.1.7.1.1.2.11. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 1 > bases</strong>  

</summary>
<blockquote>

|              |                   |
| ------------ | ----------------- |
| **Type**     | `array of string` |
| **Required** | No                |

|                      | Array restrictions |
| -------------------- | ------------------ |
| **Min items**        | N/A                |
| **Max items**        | N/A                |
| **Items unicity**    | False              |
| **Additional items** | False              |
| **Tuple validation** | See below          |

| Each item of this array must be                                                                            | Description |
| ---------------------------------------------------------------------------------------------------------- | ----------- |
| [bases items](#oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i1_bases_items) | -           |

###### <a id="autogenerated_heading_56"></a>1.1.28.1.7.1.1.2.11.1. root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 1 > bases > bases items

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i1_metadata"></a>1.1.28.1.7.1.1.2.12. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 1 > metadata</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

**Description:** Native child document metadata interpreted by its adapter.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i1_type"></a>1.1.28.1.7.1.1.2.13. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 1 > type</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

</blockquote>
<blockquote>

###### <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i2"></a>1.1.28.1.7.1.1.3. Property `root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > delegatedStage`

|                           |                        |
| ------------------------- | ---------------------- |
| **Type**                  | `object`               |
| **Required**              | No                     |
| **Additional properties** | Not allowed            |
| **Defined in**            | #/$defs/delegatedStage |

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i2_kind"></a>1.1.28.1.7.1.1.3.1. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 2 > kind</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | Yes     |

Specific value: `"delegated"`

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i2_name"></a>1.1.28.1.7.1.1.3.2. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 2 > name</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i2_position"></a>1.1.28.1.7.1.1.3.3. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 2 > position</strong>  

</summary>
<blockquote>

|                           |             |
| ------------------------- | ----------- |
| **Type**                  | `object`    |
| **Required**              | No          |
| **Additional properties** | Not allowed |

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i2_position_x"></a>1.1.28.1.7.1.1.3.3.1. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 2 > position > x</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `number` |
| **Required** | Yes      |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i2_position_y"></a>1.1.28.1.7.1.1.3.3.2. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 2 > position > y</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `number` |
| **Required** | Yes      |

</blockquote>
</details>

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i2_type"></a>1.1.28.1.7.1.1.3.4. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 2 > type</strong>  

</summary>
<blockquote>

|                        |                                                                                                                           |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| **Type**               | `string`                                                                                                                  |
| **Required**           | Yes                                                                                                                       |
| **Same definition as** | [oneOf_i0_request_network_anyOf_i0_extensions_propertyNames](#oneOf_i0_request_network_anyOf_i0_extensions_propertyNames) |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i2_configuration"></a>1.1.28.1.7.1.1.3.5. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 2 > configuration</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i2_run_when"></a>1.1.28.1.7.1.1.3.6. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 2 > run_when</strong>  

</summary>
<blockquote>

|                           |                                            |
| ------------------------- | ------------------------------------------ |
| **Type**                  | `object`                                   |
| **Required**              | No                                         |
| **Additional properties** | Not allowed                                |
| **Defined in**            | #/$defs/registeredNode/properties/run_when |

**Description:** Run this stage when its effective configuration leaf equals the specified string.

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i2_run_when_path"></a>1.1.28.1.7.1.1.3.6.1. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 2 > run_when > path</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `array` |
| **Required** | Yes     |

|                      | Array restrictions |
| -------------------- | ------------------ |
| **Min items**        | 1                  |
| **Max items**        | N/A                |
| **Items unicity**    | False              |
| **Additional items** | False              |
| **Tuple validation** | See below          |

| Each item of this array must be                                                                                   | Description |
| ----------------------------------------------------------------------------------------------------------------- | ----------- |
| [identifier](#oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i2_run_when_path_items) | -           |

###### <a id="autogenerated_heading_57"></a>1.1.28.1.7.1.1.3.6.1.1. root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 2 > run_when > path > identifier

|                        |                                                                                                                           |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| **Type**               | `string`                                                                                                                  |
| **Required**           | No                                                                                                                        |
| **Same definition as** | [oneOf_i0_request_network_anyOf_i0_extensions_propertyNames](#oneOf_i0_request_network_anyOf_i0_extensions_propertyNames) |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i2_run_when_equals"></a>1.1.28.1.7.1.1.3.6.2. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 2 > run_when > equals</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | Yes      |

</blockquote>
</details>

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i2_instance_ports"></a>1.1.28.1.7.1.1.3.7. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 2 > instance_ports</strong>  

</summary>
<blockquote>

|                           |                                                  |
| ------------------------- | ------------------------------------------------ |
| **Type**                  | `object`                                         |
| **Required**              | No                                               |
| **Additional properties** | Not allowed                                      |
| **Defined in**            | #/$defs/registeredNode/properties/instance_ports |

**Description:** Named ports owned by this instance. Empty direction lists are equivalent to omission.

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i2_instance_ports_inputs"></a>1.1.28.1.7.1.1.3.7.1. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 2 > instance_ports > inputs</strong>  

</summary>
<blockquote>

|                        |                                                                                                                 |
| ---------------------- | --------------------------------------------------------------------------------------------------------------- |
| **Type**               | `array of object`                                                                                               |
| **Required**           | No                                                                                                              |
| **Same definition as** | [inputs](#oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i0_instance_ports_inputs) |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i2_instance_ports_outputs"></a>1.1.28.1.7.1.1.3.7.2. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 2 > instance_ports > outputs</strong>  

</summary>
<blockquote>

|                        |                                                                                                                 |
| ---------------------- | --------------------------------------------------------------------------------------------------------------- |
| **Type**               | `array of object`                                                                                               |
| **Required**           | No                                                                                                              |
| **Same definition as** | [inputs](#oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i0_instance_ports_inputs) |

</blockquote>
</details>

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i2_file_inputs"></a>1.1.28.1.7.1.1.3.8. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 2 > file_inputs</strong>  

</summary>
<blockquote>

|                        |                                                                                                                    |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------ |
| **Type**               | `array`                                                                                                            |
| **Required**           | No                                                                                                                 |
| **Same definition as** | [file_inputs](#oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_file_inputs) |

**Description:** Ordered file roles. port_id identifies the endpoint independently of position.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i2_file_outputs"></a>1.1.28.1.7.1.1.3.9. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 2 > file_outputs</strong>  

</summary>
<blockquote>

|                        |                                                                                                                    |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------ |
| **Type**               | `array`                                                                                                            |
| **Required**           | No                                                                                                                 |
| **Same definition as** | [file_inputs](#oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_file_inputs) |

**Description:** Ordered file roles. port_id identifies the endpoint independently of position.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i2_registry"></a>1.1.28.1.7.1.1.3.10. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 2 > registry</strong>  

</summary>
<blockquote>

|                        |                                                                                                                           |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| **Type**               | `string`                                                                                                                  |
| **Required**           | Yes                                                                                                                       |
| **Same definition as** | [oneOf_i0_request_network_anyOf_i0_extensions_propertyNames](#oneOf_i0_request_network_anyOf_i0_extensions_propertyNames) |

**Description:** Registry scope used inside this stage.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i2_workflow"></a>1.1.28.1.7.1.1.3.11. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 2 > workflow</strong>  

</summary>
<blockquote>

|                           |                                                         |
| ------------------------- | ------------------------------------------------------- |
| **Type**                  | `object`                                                |
| **Required**              | Yes                                                     |
| **Additional properties** | Not allowed                                             |
| **Same definition as**    | [workflow](#oneOf_i0_request_network_anyOf_i0_workflow) |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i2_inputs"></a>1.1.28.1.7.1.1.3.12. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 2 > inputs</strong>  

</summary>
<blockquote>

|                           |                                                                                                                                                                    |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Type**                  | `object`                                                                                                                                                           |
| **Required**              | No                                                                                                                                                                 |
| **Additional properties** | [Each additional property must conform to the schema](#oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i2_inputs_additionalProperties) |

**Description:** Stage input ports bound to immediate child inputs. Requires workflow_inputs on the stage definition.

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i2_inputs_additionalProperties"></a>1.1.28.1.7.1.1.3.12.1. Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 2 > inputs > endpoint</strong>  

</summary>
<blockquote>

|                           |                                                                                                                                                                                                                           |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Type**                  | `object`                                                                                                                                                                                                                  |
| **Required**              | No                                                                                                                                                                                                                        |
| **Additional properties** | Not allowed                                                                                                                                                                                                               |
| **Same definition as**    | [oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i1_inputs_additionalProperties](#oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i1_inputs_additionalProperties) |

</blockquote>
</details>

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i2_id"></a>1.1.28.1.7.1.1.3.13. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 2 > id</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i2_bases"></a>1.1.28.1.7.1.1.3.14. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 2 > bases</strong>  

</summary>
<blockquote>

|              |                   |
| ------------ | ----------------- |
| **Type**     | `array of string` |
| **Required** | No                |

|                      | Array restrictions |
| -------------------- | ------------------ |
| **Min items**        | N/A                |
| **Max items**        | N/A                |
| **Items unicity**    | False              |
| **Additional items** | False              |
| **Tuple validation** | See below          |

| Each item of this array must be                                                                            | Description |
| ---------------------------------------------------------------------------------------------------------- | ----------- |
| [bases items](#oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i2_bases_items) | -           |

###### <a id="autogenerated_heading_58"></a>1.1.28.1.7.1.1.3.14.1. root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 2 > bases > bases items

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i2_metadata"></a>1.1.28.1.7.1.1.3.15. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > nodes > additionalProperties > oneOf > item 2 > metadata</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

**Description:** Native child document metadata interpreted by its adapter.

</blockquote>
</details>

</blockquote>

</blockquote>

</blockquote>
</details>

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_edges"></a>1.1.28.1.7.2. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > edges</strong>  

</summary>
<blockquote>

|                           |                                                                                                                               |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| **Type**                  | `object`                                                                                                                      |
| **Required**              | Yes                                                                                                                           |
| **Additional properties** | [Each additional property must conform to the schema](#oneOf_i0_request_network_anyOf_i0_workflow_edges_additionalProperties) |

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_edges_additionalProperties"></a>1.1.28.1.7.2.1. Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > edges > edge</strong>  

</summary>
<blockquote>

|                           |              |
| ------------------------- | ------------ |
| **Type**                  | `object`     |
| **Required**              | No           |
| **Additional properties** | Not allowed  |
| **Defined in**            | #/$defs/edge |

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_edges_additionalProperties_source"></a>1.1.28.1.7.2.1.1. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > edges > additionalProperties > source</strong>  

</summary>
<blockquote>

|                           |                                                                                                                                                                                                                           |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Type**                  | `object`                                                                                                                                                                                                                  |
| **Required**              | Yes                                                                                                                                                                                                                       |
| **Additional properties** | Not allowed                                                                                                                                                                                                               |
| **Same definition as**    | [oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i1_inputs_additionalProperties](#oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i1_inputs_additionalProperties) |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_workflow_edges_additionalProperties_target"></a>1.1.28.1.7.2.1.2. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > workflow > edges > additionalProperties > target</strong>  

</summary>
<blockquote>

|                           |                                                                                                                                                                                                                           |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Type**                  | `object`                                                                                                                                                                                                                  |
| **Required**              | Yes                                                                                                                                                                                                                       |
| **Additional properties** | Not allowed                                                                                                                                                                                                               |
| **Same definition as**    | [oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i1_inputs_additionalProperties](#oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i1_inputs_additionalProperties) |

</blockquote>
</details>

</blockquote>
</details>

</blockquote>
</details>

</blockquote>
</details>

</blockquote>
<blockquote>

##### <a id="oneOf_i0_request_network_anyOf_i1"></a>1.1.28.2. Property `root > oneOf > item 0 > request > network > anyOf > network`

**Title:** network

|                           |                     |
| ------------------------- | ------------------- |
| **Type**                  | `object`            |
| **Required**              | No                  |
| **Additional properties** | Any type allowed    |
| **Defined in**            | network.schema.json |

**Description:** Native network interchange for adapters and imports. Editors save workflow-v1. The native execution form is described by network-execution.schema.json.

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_backend"></a>1.1.28.2.1. [Optional] Property root > oneOf > item 0 > request > network > anyOf > item 1 > backend</strong>  

</summary>
<blockquote>

|                           |                                          |
| ------------------------- | ---------------------------------------- |
| **Type**                  | `object`                                 |
| **Required**              | No                                       |
| **Additional properties** | Any type allowed                         |
| **Defined in**            | common.schema.json#/$defs/networkBackend |

**Description:** Header naming the backend a network targets. With `registry_digest`, the backend rejects the network as stale when its current registry differs; without it, `version` must match when given.

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_backend_id"></a>1.1.28.2.1.1. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document > backend > id</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | Yes      |

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_backend_plugin"></a>1.1.28.2.1.2. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document > backend > plugin</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

| Restrictions                      |                                                                                                                   |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| **Must match regular expression** | ```^[A-Za-z0-9][A-Za-z0-9_.-]*$``` [Test](https://regex101.com/?regex=%5E%5BA-Za-z0-9%5D%5BA-Za-z0-9_.-%5D%2A%24) |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_backend_version"></a>1.1.28.2.1.3. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document > backend > version</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

**Description:** Backend implementation version.

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_backend_plugins"></a>1.1.28.2.1.4. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document > backend > plugins</strong>  

</summary>
<blockquote>

|              |                   |
| ------------ | ----------------- |
| **Type**     | `array of object` |
| **Required** | No                |

|                      | Array restrictions |
| -------------------- | ------------------ |
| **Min items**        | N/A                |
| **Max items**        | N/A                |
| **Items unicity**    | False              |
| **Additional items** | False              |
| **Tuple validation** | See below          |

| Each item of this array must be                                                                                              | Description |
| ---------------------------------------------------------------------------------------------------------------------------- | ----------- |
| [plugins items](#oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_backend_plugins_items) | -           |

###### <a id="autogenerated_heading_59"></a>1.1.28.2.1.4.1. root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document > backend > plugins > plugins items

|                           |             |
| ------------------------- | ----------- |
| **Type**                  | `object`    |
| **Required**              | No          |
| **Additional properties** | Not allowed |

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_backend_plugins_items_id"></a>1.1.28.2.1.4.1.1. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document > backend > plugins > plugins items > id</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | Yes      |

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_backend_plugins_items_version"></a>1.1.28.2.1.4.1.2. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document > backend > plugins > plugins items > version</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_backend_registry_digest"></a>1.1.28.2.1.5. [Optional] Property root > oneOf > item 0 > request > network > anyOf > item 1 > backend > registry_digest</strong>  

</summary>
<blockquote>

|                        |                                                                                               |
| ---------------------- | --------------------------------------------------------------------------------------------- |
| **Type**               | `string`                                                                                      |
| **Required**           | No                                                                                            |
| **Same definition as** | [digest](#oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_digest) |

**Description:** SHA-256 digest. Protocol v1 hashes the RFC 8785 canonical JSON representation.

</blockquote>
</details>

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_workflow"></a>1.1.28.2.2. [Required] Property root > oneOf > item 0 > request > network > anyOf > item 1 > workflow</strong>  

</summary>
<blockquote>

|                           |             |
| ------------------------- | ----------- |
| **Type**                  | `object`    |
| **Required**              | Yes         |
| **Additional properties** | Not allowed |

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_workflow_nodes"></a>1.1.28.2.2.1. [Required] Property root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > nodes</strong>  

</summary>
<blockquote>

|                           |                                                                                                                               |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| **Type**                  | `object`                                                                                                                      |
| **Required**              | Yes                                                                                                                           |
| **Additional properties** | [Each additional property must conform to the schema](#oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties) |

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties"></a>1.1.28.2.2.1.1. Property root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > nodes > node</strong>  

</summary>
<blockquote>

|                           |              |
| ------------------------- | ------------ |
| **Type**                  | `combining`  |
| **Required**              | No           |
| **Additional properties** | Not allowed  |
| **Defined in**            | #/$defs/node |

<blockquote>

| All of(Requirement)                                                                       |
| ----------------------------------------------------------------------------------------- |
| [item 0](#oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_allOf_i0) |
| [item 1](#oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_allOf_i1) |

<blockquote>

###### <a id="oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_allOf_i0"></a>1.1.28.2.2.1.1.1. Property `root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > nodes > additionalProperties > allOf > item 0`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_60"></a>1.1.28.2.2.1.1.1.1. If (type = null)

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_allOf_i0_then_node_type"></a>1.1.28.2.2.1.1.1.1.1. [Required] Property root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > nodes > additionalProperties > allOf > item 0 > then > node_type</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | Yes     |

Specific value: `"network"`

</blockquote>
</details>

</blockquote>
<blockquote>

###### <a id="oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_allOf_i1"></a>1.1.28.2.2.1.1.2. Property `root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > nodes > additionalProperties > allOf > item 1`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_61"></a>1.1.28.2.2.1.1.2.1. If (node_type = "network")

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_allOf_i1_then_value"></a>1.1.28.2.2.1.1.2.1.1. [Required] Property root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > nodes > additionalProperties > allOf > item 1 > then > value</strong>  

</summary>
<blockquote>

|                           |                                                                         |
| ------------------------- | ----------------------------------------------------------------------- |
| **Type**                  | `object`                                                                |
| **Required**              | Yes                                                                     |
| **Additional properties** | Not allowed                                                             |
| **Same definition as**    | [oneOf_i0_request_network_anyOf_i1](#oneOf_i0_request_network_anyOf_i1) |

**Description:** Internal adapter form. Public native imports also apply the root constraints at every nesting level.

</blockquote>
</details>

###### <a id="autogenerated_heading_62"></a>1.1.28.2.2.1.1.2.2. Else (i.e.  node_type != "network")

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_allOf_i1_else_value"></a>1.1.28.2.2.1.1.2.2.1. [Optional] Property root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > nodes > additionalProperties > allOf > item 1 > else > value</strong>  

</summary>
<blockquote>

|              |                  |
| ------------ | ---------------- |
| **Type**     | `string or null` |
| **Required** | No               |

</blockquote>
</details>

</blockquote>

</blockquote>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_type"></a>1.1.28.2.2.1.1.3. [Required] Property root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > nodes > additionalProperties > type</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | Yes      |

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_node_type"></a>1.1.28.2.2.1.1.4. [Optional] Property root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > nodes > additionalProperties > node_type</strong>  

</summary>
<blockquote>

|                |                                    |
| -------------- | ---------------------------------- |
| **Type**       | `enum (of string)`                 |
| **Required**   | No                                 |
| **Defined in** | common.schema.json#/$defs/nodeType |

**Description:** Rendering hint for a node. Backends identify a node by its `type`, never by `node_type`.

Must be one of:
* "elementary_constructor"
* "primitive"
* "empty_constructor"
* "constructor"
* "abstract"
* "output_only"
* "method"
* "const_method"
* "void_method"
* "void_const_method"
* "function"
* "void_function"
* "network"

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_qualified_id"></a>1.1.28.2.2.1.1.5. [Optional] Property root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > nodes > additionalProperties > qualified_id</strong>  

</summary>
<blockquote>

|                |                                       |
| -------------- | ------------------------------------- |
| **Type**       | `string`                              |
| **Required**   | No                                    |
| **Defined in** | common.schema.json#/$defs/qualifiedId |

**Description:** Backend-local node identifier. Canonical clients use node_path for identity and never split this string.

| Restrictions                      |                                                                                   |
| --------------------------------- | --------------------------------------------------------------------------------- |
| **Must match regular expression** | ```^[^./\\]+$``` [Test](https://regex101.com/?regex=%5E%5B%5E.%2F%5C%5C%5D%2B%24) |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_name"></a>1.1.28.2.2.1.1.6. [Optional] Property root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > nodes > additionalProperties > name</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_choices"></a>1.1.28.2.2.1.1.7. [Optional] Property root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > nodes > additionalProperties > choices</strong>  

</summary>
<blockquote>

|                        |                                                                                                                                 |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| **Type**               | `array of string`                                                                                                               |
| **Required**           | No                                                                                                                              |
| **Same definition as** | [choices](#oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_dynamic_ports_inputs_choices) |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_value"></a>1.1.28.2.2.1.1.8. [Optional] Property root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > nodes > additionalProperties > value</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

**Description:** Literal text of an elementary node (`null` for a valueless literal), or the workflow of a network node.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_configuration"></a>1.1.28.2.2.1.1.9. [Optional] Property root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > nodes > additionalProperties > configuration</strong>  

</summary>
<blockquote>

**Title:** parameters

|                           |                                                                                                                      |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| **Type**                  | `object`                                                                                                             |
| **Required**              | No                                                                                                                   |
| **Additional properties** | Any type allowed                                                                                                     |
| **Same definition as**    | [configuration](#oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_configuration) |

**Description:** The node instance's parameter document.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_run_when"></a>1.1.28.2.2.1.1.10. [Optional] Property root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > nodes > additionalProperties > run_when</strong>  

</summary>
<blockquote>

|                           |                                                                                                      |
| ------------------------- | ---------------------------------------------------------------------------------------------------- |
| **Type**                  | `object`                                                                                             |
| **Required**              | No                                                                                                   |
| **Additional properties** | Not allowed                                                                                          |
| **Same definition as**    | [run_when](#oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i2_run_when) |

**Description:** Run this stage when its effective configuration leaf equals the specified string.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_parameter_resource"></a>1.1.28.2.2.1.1.11. [Optional] Property root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > nodes > additionalProperties > parameter_resource</strong>  

</summary>
<blockquote>

|                |                                                                             |
| -------------- | --------------------------------------------------------------------------- |
| **Type**       | `const`                                                                     |
| **Required**   | No                                                                          |
| **Defined in** | workflow-v1.schema.json#/$defs/registeredNode/properties/parameter_resource |

**Description:** The literal value identifies a parameter resource owned by the enclosing delegated stage.

Specific value: `true`

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_instance_ports"></a>1.1.28.2.2.1.1.12. [Optional] Property root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > nodes > additionalProperties > instance_ports</strong>  

</summary>
<blockquote>

|                           |                                                                                                                  |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| **Type**                  | `object`                                                                                                         |
| **Required**              | No                                                                                                               |
| **Additional properties** | Not allowed                                                                                                      |
| **Same definition as**    | [instance_ports](#oneOf_i0_request_network_anyOf_i0_workflow_nodes_additionalProperties_oneOf_i2_instance_ports) |

**Description:** Named ports owned by this instance. Empty direction lists are equivalent to omission.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_file_inputs"></a>1.1.28.2.2.1.1.13. [Optional] Property root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > nodes > additionalProperties > file_inputs</strong>  

</summary>
<blockquote>

|                        |                                                                                                                    |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------ |
| **Type**               | `array`                                                                                                            |
| **Required**           | No                                                                                                                 |
| **Same definition as** | [file_inputs](#oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_file_inputs) |

**Description:** Ordered file roles. port_id identifies the endpoint independently of position.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_file_outputs"></a>1.1.28.2.2.1.1.14. [Optional] Property root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > nodes > additionalProperties > file_outputs</strong>  

</summary>
<blockquote>

|                        |                                                                                                                    |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------ |
| **Type**               | `array`                                                                                                            |
| **Required**           | No                                                                                                                 |
| **Same definition as** | [file_inputs](#oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_file_inputs) |

**Description:** Ordered file roles. port_id identifies the endpoint independently of position.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_position"></a>1.1.28.2.2.1.1.15. [Optional] Property root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > nodes > additionalProperties > position</strong>  

</summary>
<blockquote>

|                           |                                    |
| ------------------------- | ---------------------------------- |
| **Type**                  | `object`                           |
| **Required**              | No                                 |
| **Additional properties** | Not allowed                        |
| **Defined in**            | common.schema.json#/$defs/position |

**Description:** Canvas position written by the editor.

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_position_x"></a>1.1.28.2.2.1.1.15.1. [Required] Property root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > nodes > additionalProperties > position > x</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `number` |
| **Required** | Yes      |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_position_y"></a>1.1.28.2.2.1.1.15.2. [Required] Property root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > nodes > additionalProperties > position > y</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `number` |
| **Required** | Yes      |

</blockquote>
</details>

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_parameter_bindings"></a>1.1.28.2.2.1.1.16. [Optional] Property root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > nodes > additionalProperties > parameter_bindings</strong>  

</summary>
<blockquote>

|                           |                                             |
| ------------------------- | ------------------------------------------- |
| **Type**                  | `object`                                    |
| **Required**              | No                                          |
| **Additional properties** | Not allowed                                 |
| **Defined in**            | common.schema.json#/$defs/parameterBindings |

**Description:** Fields exposed as typed input or output ports. Paths address entries in the JSON parameter tree.

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_parameter_bindings_exposures"></a>1.1.28.2.2.1.1.16.1. [Required] Property root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > nodes > additionalProperties > parameter_bindings > exposures</strong>  

</summary>
<blockquote>

|              |                   |
| ------------ | ----------------- |
| **Type**     | `array of object` |
| **Required** | Yes               |

|                      | Array restrictions |
| -------------------- | ------------------ |
| **Min items**        | N/A                |
| **Max items**        | N/A                |
| **Items unicity**    | False              |
| **Additional items** | False              |
| **Tuple validation** | See below          |

| Each item of this array must be                                                                                              | Description |
| ---------------------------------------------------------------------------------------------------------------------------- | ----------- |
| [exposures items](#oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_parameter_bindings_exposures_items) | -           |

###### <a id="autogenerated_heading_63"></a>1.1.28.2.2.1.1.16.1.1. root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > nodes > additionalProperties > parameter_bindings > exposures > exposures items

|                           |             |
| ------------------------- | ----------- |
| **Type**                  | `object`    |
| **Required**              | No          |
| **Additional properties** | Not allowed |

###### <a id="autogenerated_heading_64"></a>1.1.28.2.2.1.1.16.1.1.1. If (type = "selection")

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_65"></a>1.1.28.2.2.1.1.16.1.1.1.1. The following properties are required
* choices

###### <a id="autogenerated_heading_66"></a>1.1.28.2.2.1.1.16.1.1.2. Else (i.e.  type != "selection")

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `combining`      |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_67"></a>1.1.28.2.2.1.1.16.1.1.2.1. Must **not** be

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_68"></a>1.1.28.2.2.1.1.16.1.1.2.1.1. The following properties are required
* choices

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_parameter_bindings_exposures_items_path"></a>1.1.28.2.2.1.1.16.1.1.3. [Required] Property root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > nodes > additionalProperties > parameter_bindings > exposures > exposures items > path</strong>  

</summary>
<blockquote>

|              |                   |
| ------------ | ----------------- |
| **Type**     | `array of string` |
| **Required** | Yes               |

**Description:** Section names followed by the entry name.

|                      | Array restrictions |
| -------------------- | ------------------ |
| **Min items**        | 1                  |
| **Max items**        | N/A                |
| **Items unicity**    | False              |
| **Additional items** | False              |
| **Tuple validation** | See below          |

| Each item of this array must be                                                                                                    | Description |
| ---------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| [path items](#oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_parameter_bindings_exposures_items_path_items) | -           |

###### <a id="autogenerated_heading_69"></a>1.1.28.2.2.1.1.16.1.1.3.1. root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > nodes > additionalProperties > parameter_bindings > exposures > exposures items > path > path items

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_parameter_bindings_exposures_items_type"></a>1.1.28.2.2.1.1.16.1.1.4. [Required] Property root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > nodes > additionalProperties > parameter_bindings > exposures > exposures items > type</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | Yes      |

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_parameter_bindings_exposures_items_choices"></a>1.1.28.2.2.1.1.16.1.1.5. [Optional] Property root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > nodes > additionalProperties > parameter_bindings > exposures > exposures items > choices</strong>  

</summary>
<blockquote>

|                        |                                                                                                                                 |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| **Type**               | `array of string`                                                                                                               |
| **Required**           | No                                                                                                                              |
| **Same definition as** | [choices](#oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_dynamic_ports_inputs_choices) |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_parameter_bindings_exposures_items_input"></a>1.1.28.2.2.1.1.16.1.1.6. [Required] Property root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > nodes > additionalProperties > parameter_bindings > exposures > exposures items > input</strong>  

</summary>
<blockquote>

|              |           |
| ------------ | --------- |
| **Type**     | `boolean` |
| **Required** | Yes       |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_parameter_bindings_exposures_items_output"></a>1.1.28.2.2.1.1.16.1.1.7. [Required] Property root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > nodes > additionalProperties > parameter_bindings > exposures > exposures items > output</strong>  

</summary>
<blockquote>

|              |           |
| ------------ | --------- |
| **Type**     | `boolean` |
| **Required** | Yes       |

</blockquote>
</details>

</blockquote>
</details>

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_configuration_exposures"></a>1.1.28.2.2.1.1.17. [Optional] Property root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > nodes > additionalProperties > configuration_exposures</strong>  

</summary>
<blockquote>

|                           |                                                                                                                 |
| ------------------------- | --------------------------------------------------------------------------------------------------------------- |
| **Type**                  | `object`                                                                                                        |
| **Required**              | No                                                                                                              |
| **Additional properties** | Not allowed                                                                                                     |
| **Same definition as**    | [parameter_bindings](#oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_parameter_bindings) |

**Description:** Editor-only typed ports for an inline configuration.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_arguments"></a>1.1.28.2.2.1.1.18. [Optional] Property root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > nodes > additionalProperties > arguments</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `array` |
| **Required** | No      |

|                      | Array restrictions |
| -------------------- | ------------------ |
| **Min items**        | N/A                |
| **Max items**        | N/A                |
| **Items unicity**    | False              |
| **Additional items** | False              |
| **Tuple validation** | See below          |

| Each item of this array must be                                                                    | Description |
| -------------------------------------------------------------------------------------------------- | ----------- |
| [argument](#oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_arguments_items) | -           |

###### <a id="autogenerated_heading_70"></a>1.1.28.2.2.1.1.18.1. root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > nodes > additionalProperties > arguments > argument

|                           |                                    |
| ------------------------- | ---------------------------------- |
| **Type**                  | `object`                           |
| **Required**              | No                                 |
| **Additional properties** | Not allowed                        |
| **Defined in**            | common.schema.json#/$defs/argument |

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_arguments_items_choices"></a>1.1.28.2.2.1.1.18.1.1. [Optional] Property root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > nodes > additionalProperties > arguments > arguments items > choices</strong>  

</summary>
<blockquote>

|                        |                                                                                                                                 |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| **Type**               | `array of string`                                                                                                               |
| **Required**           | No                                                                                                                              |
| **Same definition as** | [choices](#oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_dynamic_ports_inputs_choices) |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_arguments_items_name"></a>1.1.28.2.2.1.1.18.1.2. [Required] Property root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > nodes > additionalProperties > arguments > arguments items > name</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | Yes      |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_arguments_items_type"></a>1.1.28.2.2.1.1.18.1.3. [Required] Property root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > nodes > additionalProperties > arguments > arguments items > type</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | Yes      |

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_arguments_items_connection_type"></a>1.1.28.2.2.1.1.18.1.4. [Required] Property root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > nodes > additionalProperties > arguments > arguments items > connection_type</strong>  

</summary>
<blockquote>

|              |                    |
| ------------ | ------------------ |
| **Type**     | `enum (of string)` |
| **Required** | Yes                |

Must be one of:
* "input"
* "output"
* "pass_through"

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_arguments_items_max_connections"></a>1.1.28.2.2.1.1.18.1.5. [Optional] Property root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > nodes > additionalProperties > arguments > arguments items > max_connections</strong>  

</summary>
<blockquote>

|                        |                                                                                                                                                 |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| **Type**               | `integer or null`                                                                                                                               |
| **Required**           | No                                                                                                                                              |
| **Same definition as** | [max_connections](#oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_dynamic_ports_inputs_max_connections) |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_arguments_items_min_connections"></a>1.1.28.2.2.1.1.18.1.6. [Optional] Property root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > nodes > additionalProperties > arguments > arguments items > min_connections</strong>  

</summary>
<blockquote>

|              |           |
| ------------ | --------- |
| **Type**     | `integer` |
| **Required** | No        |

| Restrictions |        |
| ------------ | ------ |
| **Minimum**  | &ge; 0 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_arguments_items_runtime_value"></a>1.1.28.2.2.1.1.18.1.7. [Optional] Property root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > nodes > additionalProperties > arguments > arguments items > runtime_value</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | No      |

Specific value: `true`

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_arguments_items_runtime_input"></a>1.1.28.2.2.1.1.18.1.8. [Optional] Property root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > nodes > additionalProperties > arguments > arguments items > runtime_input</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | No      |

Specific value: `true`

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_arguments_items_file_path"></a>1.1.28.2.2.1.1.18.1.9. [Optional] Property root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > nodes > additionalProperties > arguments > arguments items > file_path</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

**Description:** Path declared by this File port.

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_arguments_items_configuration_path"></a>1.1.28.2.2.1.1.18.1.10. [Optional] Property root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > nodes > additionalProperties > arguments > arguments items > configuration_path</strong>  

</summary>
<blockquote>

|              |                   |
| ------------ | ----------------- |
| **Type**     | `array of string` |
| **Required** | No                |

**Description:** For a configuration output, the path of the scalar value in the source node's configuration.

|                      | Array restrictions |
| -------------------- | ------------------ |
| **Min items**        | 1                  |
| **Max items**        | N/A                |
| **Items unicity**    | False              |
| **Additional items** | False              |
| **Tuple validation** | See below          |

| Each item of this array must be                                                                                                             | Description |
| ------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| [configuration_path items](#oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_arguments_items_configuration_path_items) | -           |

###### <a id="autogenerated_heading_71"></a>1.1.28.2.2.1.1.18.1.10.1. root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > nodes > additionalProperties > arguments > arguments items > configuration_path > configuration_path items

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_arguments_items_base"></a>1.1.28.2.2.1.1.18.1.11. [Optional] Property root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > nodes > additionalProperties > arguments > arguments items > base</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_arguments_items_bases"></a>1.1.28.2.2.1.1.18.1.12. [Optional] Property root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > nodes > additionalProperties > arguments > arguments items > bases</strong>  

</summary>
<blockquote>

|                        |                                                                                                                                 |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| **Type**               | `array of string`                                                                                                               |
| **Required**           | No                                                                                                                              |
| **Same definition as** | [replace](#oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_dynamic_ports_inputs_replace) |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_arguments_items_port_id"></a>1.1.28.2.2.1.1.18.1.13. [Optional] Property root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > nodes > additionalProperties > arguments > arguments items > port_id</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

**Description:** Stable identifier within a direction; the argument name is used when omitted.

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_inputs"></a>1.1.28.2.2.1.1.19. [Optional] Property root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > nodes > additionalProperties > inputs</strong>  

</summary>
<blockquote>

|                |                                  |
| -------------- | -------------------------------- |
| **Type**       | `array of integer`               |
| **Required**   | No                               |
| **Defined in** | common.schema.json#/$defs/inputs |

**Description:** Indices into `arguments`, one per input port.

|                      | Array restrictions |
| -------------------- | ------------------ |
| **Min items**        | N/A                |
| **Max items**        | N/A                |
| **Items unicity**    | True               |
| **Additional items** | False              |
| **Tuple validation** | See below          |

| Each item of this array must be                                                                     | Description |
| --------------------------------------------------------------------------------------------------- | ----------- |
| [inputs items](#oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_inputs_items) | -           |

###### <a id="autogenerated_heading_72"></a>1.1.28.2.2.1.1.19.1. root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > nodes > additionalProperties > inputs > inputs items

|              |           |
| ------------ | --------- |
| **Type**     | `integer` |
| **Required** | No        |

| Restrictions |        |
| ------------ | ------ |
| **Minimum**  | &ge; 0 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_outputs"></a>1.1.28.2.2.1.1.20. [Optional] Property root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > nodes > additionalProperties > outputs</strong>  

</summary>
<blockquote>

|                |                                   |
| -------------- | --------------------------------- |
| **Type**       | `array of integer`                |
| **Required**   | No                                |
| **Defined in** | common.schema.json#/$defs/outputs |

**Description:** Indices into `arguments`, one per output port; -1 is the node itself (SELF).

|                      | Array restrictions |
| -------------------- | ------------------ |
| **Min items**        | N/A                |
| **Max items**        | N/A                |
| **Items unicity**    | True               |
| **Additional items** | False              |
| **Tuple validation** | See below          |

| Each item of this array must be                                                                       | Description |
| ----------------------------------------------------------------------------------------------------- | ----------- |
| [outputs items](#oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_outputs_items) | -           |

###### <a id="autogenerated_heading_73"></a>1.1.28.2.2.1.1.20.1. root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > nodes > additionalProperties > outputs > outputs items

|              |           |
| ------------ | --------- |
| **Type**     | `integer` |
| **Required** | No        |

| Restrictions |         |
| ------------ | ------- |
| **Minimum**  | &ge; -1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_base"></a>1.1.28.2.2.1.1.21. [Optional] Property root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > nodes > additionalProperties > base</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_bases"></a>1.1.28.2.2.1.1.22. [Optional] Property root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > nodes > additionalProperties > bases</strong>  

</summary>
<blockquote>

|                        |                                                                                                                                 |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| **Type**               | `array of string`                                                                                                               |
| **Required**           | No                                                                                                                              |
| **Same definition as** | [replace](#oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_dynamic_ports_inputs_replace) |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_derived"></a>1.1.28.2.2.1.1.23. [Optional] Property root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > nodes > additionalProperties > derived</strong>  

</summary>
<blockquote>

|                        |                                                                                                                                 |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| **Type**               | `array of string`                                                                                                               |
| **Required**           | No                                                                                                                              |
| **Same definition as** | [replace](#oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_dynamic_ports_inputs_replace) |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_display_name"></a>1.1.28.2.2.1.1.24. [Optional] Property root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > nodes > additionalProperties > display_name</strong>  

</summary>
<blockquote>

|                |                      |
| -------------- | -------------------- |
| **Type**       | `string`             |
| **Required**   | No                   |
| **Defined in** | #/$defs/registryCopy |

**Description:** Registry metadata repeated on a node instance. CORAL accepts it only when it equals the registry entry's value.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_variant_name"></a>1.1.28.2.2.1.1.25. [Optional] Property root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > nodes > additionalProperties > variant_name</strong>  

</summary>
<blockquote>

|                        |                                                                                                     |
| ---------------------- | --------------------------------------------------------------------------------------------------- |
| **Type**               | `string`                                                                                            |
| **Required**           | No                                                                                                  |
| **Same definition as** | [display_name](#oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_display_name) |

**Description:** Registry metadata repeated on a node instance. CORAL accepts it only when it equals the registry entry's value.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_overload_group"></a>1.1.28.2.2.1.1.26. [Optional] Property root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > nodes > additionalProperties > overload_group</strong>  

</summary>
<blockquote>

|                        |                                                                                                     |
| ---------------------- | --------------------------------------------------------------------------------------------------- |
| **Type**               | `string`                                                                                            |
| **Required**           | No                                                                                                  |
| **Same definition as** | [display_name](#oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_display_name) |

**Description:** Registry metadata repeated on a node instance. CORAL accepts it only when it equals the registry entry's value.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_operation"></a>1.1.28.2.2.1.1.27. [Optional] Property root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > nodes > additionalProperties > operation</strong>  

</summary>
<blockquote>

|                        |                                                                                                     |
| ---------------------- | --------------------------------------------------------------------------------------------------- |
| **Type**               | `string`                                                                                            |
| **Required**           | No                                                                                                  |
| **Same definition as** | [display_name](#oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_display_name) |

**Description:** Registry metadata repeated on a node instance. CORAL accepts it only when it equals the registry entry's value.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_class_name"></a>1.1.28.2.2.1.1.28. [Optional] Property root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > nodes > additionalProperties > class_name</strong>  

</summary>
<blockquote>

|                        |                                                                                                     |
| ---------------------- | --------------------------------------------------------------------------------------------------- |
| **Type**               | `string`                                                                                            |
| **Required**           | No                                                                                                  |
| **Same definition as** | [display_name](#oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_display_name) |

**Description:** Registry metadata repeated on a node instance. CORAL accepts it only when it equals the registry entry's value.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_method_name"></a>1.1.28.2.2.1.1.29. [Optional] Property root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > nodes > additionalProperties > method_name</strong>  

</summary>
<blockquote>

|                        |                                                                                                     |
| ---------------------- | --------------------------------------------------------------------------------------------------- |
| **Type**               | `string`                                                                                            |
| **Required**           | No                                                                                                  |
| **Same definition as** | [display_name](#oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_display_name) |

**Description:** Registry metadata repeated on a node instance. CORAL accepts it only when it equals the registry entry's value.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_output_type"></a>1.1.28.2.2.1.1.30. [Optional] Property root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > nodes > additionalProperties > output_type</strong>  

</summary>
<blockquote>

|                        |                                                                                                     |
| ---------------------- | --------------------------------------------------------------------------------------------------- |
| **Type**               | `string`                                                                                            |
| **Required**           | No                                                                                                  |
| **Same definition as** | [display_name](#oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_display_name) |

**Description:** Registry metadata repeated on a node instance. CORAL accepts it only when it equals the registry entry's value.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_description"></a>1.1.28.2.2.1.1.31. [Optional] Property root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > nodes > additionalProperties > description</strong>  

</summary>
<blockquote>

|                        |                                                                                                     |
| ---------------------- | --------------------------------------------------------------------------------------------------- |
| **Type**               | `string`                                                                                            |
| **Required**           | No                                                                                                  |
| **Same definition as** | [display_name](#oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_display_name) |

**Description:** Registry metadata repeated on a node instance. CORAL accepts it only when it equals the registry entry's value.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_is_valid"></a>1.1.28.2.2.1.1.32. [Optional] Property root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > nodes > additionalProperties > is_valid</strong>  

</summary>
<blockquote>

|              |           |
| ------------ | --------- |
| **Type**     | `boolean` |
| **Required** | No        |

**Description:** Validity flag written by older editor releases; backends ignore it.

</blockquote>
</details>

</blockquote>
</details>

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_workflow_edges"></a>1.1.28.2.2.2. [Required] Property root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > edges</strong>  

</summary>
<blockquote>

|                           |                                                                                                                               |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| **Type**                  | `object`                                                                                                                      |
| **Required**              | Yes                                                                                                                           |
| **Additional properties** | [Each additional property must conform to the schema](#oneOf_i0_request_network_anyOf_i1_workflow_edges_additionalProperties) |

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_workflow_edges_additionalProperties"></a>1.1.28.2.2.2.1. Property root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > edges > edge</strong>  

</summary>
<blockquote>

|                           |              |
| ------------------------- | ------------ |
| **Type**                  | `combining`  |
| **Required**              | No           |
| **Additional properties** | Not allowed  |
| **Defined in**            | #/$defs/edge |

**Description:** Connects an output port of `source` to an input port of `target`. A port is a position in the node's `outputs` or `inputs`, or the handle of a parameter port.

<blockquote>

| All of(Requirement)                                                                       |
| ----------------------------------------------------------------------------------------- |
| [item 0](#oneOf_i0_request_network_anyOf_i1_workflow_edges_additionalProperties_allOf_i0) |
| [item 1](#oneOf_i0_request_network_anyOf_i1_workflow_edges_additionalProperties_allOf_i1) |

<blockquote>

###### <a id="oneOf_i0_request_network_anyOf_i1_workflow_edges_additionalProperties_allOf_i0"></a>1.1.28.2.2.2.1.1. Property `root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > edges > additionalProperties > allOf > item 0`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `combining`      |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

<blockquote>

| One of(Option)                                                                                     |
| -------------------------------------------------------------------------------------------------- |
| [item 0](#oneOf_i0_request_network_anyOf_i1_workflow_edges_additionalProperties_allOf_i0_oneOf_i0) |
| [item 1](#oneOf_i0_request_network_anyOf_i1_workflow_edges_additionalProperties_allOf_i0_oneOf_i1) |

<blockquote>

###### <a id="oneOf_i0_request_network_anyOf_i1_workflow_edges_additionalProperties_allOf_i0_oneOf_i0"></a>1.1.28.2.2.2.1.1.1. Property `root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > edges > additionalProperties > allOf > item 0 > oneOf > item 0`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_74"></a>1.1.28.2.2.2.1.1.1.1. The following properties are required
* source_output

</blockquote>
<blockquote>

###### <a id="oneOf_i0_request_network_anyOf_i1_workflow_edges_additionalProperties_allOf_i0_oneOf_i1"></a>1.1.28.2.2.2.1.1.2. Property `root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > edges > additionalProperties > allOf > item 0 > oneOf > item 1`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_75"></a>1.1.28.2.2.2.1.1.2.1. The following properties are required
* source_handle

</blockquote>

</blockquote>

</blockquote>
<blockquote>

###### <a id="oneOf_i0_request_network_anyOf_i1_workflow_edges_additionalProperties_allOf_i1"></a>1.1.28.2.2.2.1.2. Property `root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > edges > additionalProperties > allOf > item 1`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `combining`      |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

<blockquote>

| One of(Option)                                                                                     |
| -------------------------------------------------------------------------------------------------- |
| [item 0](#oneOf_i0_request_network_anyOf_i1_workflow_edges_additionalProperties_allOf_i1_oneOf_i0) |
| [item 1](#oneOf_i0_request_network_anyOf_i1_workflow_edges_additionalProperties_allOf_i1_oneOf_i1) |

<blockquote>

###### <a id="oneOf_i0_request_network_anyOf_i1_workflow_edges_additionalProperties_allOf_i1_oneOf_i0"></a>1.1.28.2.2.2.1.2.1. Property `root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > edges > additionalProperties > allOf > item 1 > oneOf > item 0`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_76"></a>1.1.28.2.2.2.1.2.1.1. The following properties are required
* target_input

</blockquote>
<blockquote>

###### <a id="oneOf_i0_request_network_anyOf_i1_workflow_edges_additionalProperties_allOf_i1_oneOf_i1"></a>1.1.28.2.2.2.1.2.2. Property `root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > edges > additionalProperties > allOf > item 1 > oneOf > item 1`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_77"></a>1.1.28.2.2.2.1.2.2.1. The following properties are required
* target_handle

</blockquote>

</blockquote>

</blockquote>

</blockquote>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_workflow_edges_additionalProperties_source"></a>1.1.28.2.2.2.1.3. [Required] Property root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > edges > additionalProperties > source</strong>  

</summary>
<blockquote>

|              |           |
| ------------ | --------- |
| **Type**     | `integer` |
| **Required** | Yes       |

| Restrictions |        |
| ------------ | ------ |
| **Minimum**  | &ge; 0 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_workflow_edges_additionalProperties_target"></a>1.1.28.2.2.2.1.4. [Required] Property root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > edges > additionalProperties > target</strong>  

</summary>
<blockquote>

|              |           |
| ------------ | --------- |
| **Type**     | `integer` |
| **Required** | Yes       |

| Restrictions |        |
| ------------ | ------ |
| **Minimum**  | &ge; 0 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_workflow_edges_additionalProperties_source_output"></a>1.1.28.2.2.2.1.5. [Optional] Property root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > edges > additionalProperties > source_output</strong>  

</summary>
<blockquote>

|              |           |
| ------------ | --------- |
| **Type**     | `integer` |
| **Required** | No        |

| Restrictions |        |
| ------------ | ------ |
| **Minimum**  | &ge; 0 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_workflow_edges_additionalProperties_target_input"></a>1.1.28.2.2.2.1.6. [Optional] Property root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > edges > additionalProperties > target_input</strong>  

</summary>
<blockquote>

|              |           |
| ------------ | --------- |
| **Type**     | `integer` |
| **Required** | No        |

| Restrictions |        |
| ------------ | ------ |
| **Minimum**  | &ge; 0 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_workflow_edges_additionalProperties_source_handle"></a>1.1.28.2.2.2.1.7. [Optional] Property root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > edges > additionalProperties > source_handle</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

**Description:** Stable configuration output port ID.

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_workflow_edges_additionalProperties_target_handle"></a>1.1.28.2.2.2.1.8. [Optional] Property root > oneOf > item 0 > request > network > anyOf > item 1 > workflow > edges > additionalProperties > target_handle</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

**Description:** Stable configuration input port ID.

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

</blockquote>
</details>

</blockquote>
</details>

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_version"></a>1.1.28.2.3. [Optional] Property root > oneOf > item 0 > request > network > anyOf > item 1 > version</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | No      |

Specific value: `1`

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_author"></a>1.1.28.2.4. [Optional] Property root > oneOf > item 0 > request > network > anyOf > item 1 > author</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_date_time_utc"></a>1.1.28.2.5. [Optional] Property root > oneOf > item 0 > request > network > anyOf > item 1 > date_time_utc</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

**Description:** ISO 8601 date and time in UTC.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_plugin"></a>1.1.28.2.6. [Optional] Property root > oneOf > item 0 > request > network > anyOf > item 1 > plugin</strong>  

</summary>
<blockquote>

|                           |                                  |
| ------------------------- | -------------------------------- |
| **Type**                  | `object`                         |
| **Required**              | No                               |
| **Additional properties** | Any type allowed                 |
| **Defined in**            | common.schema.json#/$defs/plugin |

**Description:** Initialization object passed unchanged to the backend plugin. CORAL reads `MPI.enabled`; the deal.II plugin also reads `MPI.args` and `MPI.max_num_threads`. Other keys belong to the plugin.

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_plugin_MPI"></a>1.1.28.2.6.1. [Optional] Property root > oneOf > item 0 > request > network > anyOf > item 1 > plugin > MPI</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_plugin_MPI_enabled"></a>1.1.28.2.6.1.1. [Optional] Property root > oneOf > item 0 > request > network > anyOf > item 1 > plugin > MPI > enabled</strong>  

</summary>
<blockquote>

|              |           |
| ------------ | --------- |
| **Type**     | `boolean` |
| **Required** | No        |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_plugin_MPI_max_num_threads"></a>1.1.28.2.6.1.2. [Optional] Property root > oneOf > item 0 > request > network > anyOf > item 1 > plugin > MPI > max_num_threads</strong>  

</summary>
<blockquote>

|              |           |
| ------------ | --------- |
| **Type**     | `integer` |
| **Required** | No        |

| Restrictions |        |
| ------------ | ------ |
| **Minimum**  | &ge; 0 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i1_plugin_MPI_args"></a>1.1.28.2.6.1.3. [Optional] Property root > oneOf > item 0 > request > network > anyOf > item 1 > plugin > MPI > args</strong>  

</summary>
<blockquote>

|              |                   |
| ------------ | ----------------- |
| **Type**     | `array of string` |
| **Required** | No                |

|                      | Array restrictions |
| -------------------- | ------------------ |
| **Min items**        | N/A                |
| **Max items**        | N/A                |
| **Items unicity**    | False              |
| **Additional items** | False              |
| **Tuple validation** | See below          |

| Each item of this array must be                                        | Description |
| ---------------------------------------------------------------------- | ----------- |
| [args items](#oneOf_i0_request_network_anyOf_i1_plugin_MPI_args_items) | -           |

###### <a id="autogenerated_heading_78"></a>1.1.28.2.6.1.3.1. root > oneOf > item 0 > request > network > anyOf > item 1 > plugin > MPI > args > args items

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

</blockquote>
</details>

</blockquote>
</details>

</blockquote>
</details>

</blockquote>

</blockquote>

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_validate_only"></a>1.1.29. [Optional] Property root > oneOf > item 0 > request > validate_only</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | No      |

**Description:** Check the proposed configuration without saving. Requires configure_validation in discovery.

Specific value: `true`

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_configuration"></a>1.1.30. [Optional] Property root > oneOf > item 0 > request > configuration</strong>  

</summary>
<blockquote>

**Title:** parameters

|                           |                                                                                                                      |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| **Type**                  | `object`                                                                                                             |
| **Required**              | No                                                                                                                   |
| **Additional properties** | Any type allowed                                                                                                     |
| **Same definition as**    | [configuration](#oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_configuration) |

**Description:** The parameter tree the editor reads and writes: sections of entries in deal.II's full JSON form, every value a string. deal.II alias entries and its compressed `Short` JSON form are outside this tree.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_configuration_digest"></a>1.1.31. [Optional] Property root > oneOf > item 0 > request > configuration_digest</strong>  

</summary>
<blockquote>

|                           |                                               |
| ------------------------- | --------------------------------------------- |
| **Type**                  | `combining`                                   |
| **Required**              | No                                            |
| **Additional properties** | Any type allowed                              |
| **Defined in**            | common.schema.json#/$defs/configurationDigest |

**Description:** The `configuration_digest` from the latest discovery, unchanged.

<blockquote>

| Any of(Option)                                                    |
| ----------------------------------------------------------------- |
| [item 0](#oneOf_i0_request_configuration_digest_anyOf_i0)         |
| [registryDigest](#oneOf_i0_request_configuration_digest_anyOf_i1) |

<blockquote>

##### <a id="oneOf_i0_request_configuration_digest_anyOf_i0"></a>1.1.31.1. Property `root > oneOf > item 0 > request > configuration_digest > anyOf > item 0`

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | No      |

Specific value: `""`

</blockquote>
<blockquote>

##### <a id="oneOf_i0_request_configuration_digest_anyOf_i1"></a>1.1.31.2. Property `root > oneOf > item 0 > request > configuration_digest > anyOf > registryDigest`

|                        |                                                                                               |
| ---------------------- | --------------------------------------------------------------------------------------------- |
| **Type**               | `string`                                                                                      |
| **Required**           | No                                                                                            |
| **Same definition as** | [digest](#oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_digest) |

**Description:** SHA-256 digest. Protocol v1 hashes the RFC 8785 canonical JSON representation.

</blockquote>

</blockquote>

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_registry_digest"></a>1.1.32. [Optional] Property root > oneOf > item 0 > request > registry_digest</strong>  

</summary>
<blockquote>

|                |                  |
| -------------- | ---------------- |
| **Type**       | `string`         |
| **Required**   | No               |
| **Defined in** | #/$defs/revision |

**Description:** Registry revision observed when the client prepared this request.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_run_id"></a>1.1.33. [Optional] Property root > oneOf > item 0 > request > run_id</strong>  

</summary>
<blockquote>

|                |                |
| -------------- | -------------- |
| **Type**       | `string`       |
| **Required**   | No             |
| **Defined in** | #/$defs/run_id |

| Restrictions                      |                                                                                             |
| --------------------------------- | ------------------------------------------------------------------------------------------- |
| **Must match regular expression** | ```^run-[a-f0-9]{32}$``` [Test](https://regex101.com/?regex=%5Erun-%5Ba-f0-9%5D%7B32%7D%24) |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_document"></a>1.1.34. [Optional] Property root > oneOf > item 0 > request > document</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_qualified_id"></a>1.1.35. [Optional] Property root > oneOf > item 0 > request > qualified_id</strong>  

</summary>
<blockquote>

|                        |                                                                                                     |
| ---------------------- | --------------------------------------------------------------------------------------------------- |
| **Type**               | `string`                                                                                            |
| **Required**           | No                                                                                                  |
| **Same definition as** | [qualified_id](#oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_qualified_id) |

**Description:** Backend-local node identifier. Canonical clients use node_path for identity and never split this string.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_name"></a>1.1.36. [Optional] Property root > oneOf > item 0 > request > name</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_offset"></a>1.1.37. [Optional] Property root > oneOf > item 0 > request > offset</strong>  

</summary>
<blockquote>

|              |           |
| ------------ | --------- |
| **Type**     | `integer` |
| **Required** | No        |

**Description:** Zero-based byte offset in the artifact.

| Restrictions |                       |
| ------------ | --------------------- |
| **Minimum**  | &ge; 0                |
| **Maximum**  | &le; 9007199254740991 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_limit"></a>1.1.38. [Optional] Property root > oneOf > item 0 > request > limit</strong>  

</summary>
<blockquote>

|              |           |
| ------------ | --------- |
| **Type**     | `integer` |
| **Required** | No        |

**Description:** Maximum log bytes in a page. Defaults to 65536.

| Restrictions |            |
| ------------ | ---------- |
| **Minimum**  | &ge; 4     |
| **Maximum**  | &le; 65536 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_cursor"></a>1.1.39. [Optional] Property root > oneOf > item 0 > request > cursor</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

**Description:** Opaque continuation from a previous log page of this run.

| Restrictions   |     |
| -------------- | --- |
| **Min length** | 1   |
| **Max length** | 256 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_accept_partial"></a>1.1.40. [Optional] Property root > oneOf > item 0 > request > accept_partial</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

**Description:** Opaque token accepting the partial execution offered for this graph and its revisions.

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_artifact_revision"></a>1.1.41. [Optional] Property root > oneOf > item 0 > request > artifact_revision</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_location_id"></a>1.1.42. [Optional] Property root > oneOf > item 0 > request > location_id</strong>  

</summary>
<blockquote>

|                |                                              |
| -------------- | -------------------------------------------- |
| **Type**       | `string`                                     |
| **Required**   | No                                           |
| **Defined in** | common.schema.json#/$defs/workflowLocationId |

| Restrictions                      |                                                                                                           |
| --------------------------------- | --------------------------------------------------------------------------------------------------------- |
| **Max length**                    | 64                                                                                                        |
| **Must match regular expression** | ```^[A-Za-z][A-Za-z0-9_-]*$``` [Test](https://regex101.com/?regex=%5E%5BA-Za-z%5D%5BA-Za-z0-9_-%5D%2A%24) |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_workflow_name"></a>1.1.43. [Optional] Property root > oneOf > item 0 > request > workflow_name</strong>  

</summary>
<blockquote>

|                |                      |
| -------------- | -------------------- |
| **Type**       | `string`             |
| **Required**   | No                   |
| **Defined in** | #/$defs/workflowName |

**Description:** A JSON file name within a configured workflow location.

| Restrictions                      |                                                                                                                                     |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| **Max length**                    | 128                                                                                                                                 |
| **Must match regular expression** | ```^[A-Za-z0-9_][A-Za-z0-9_. -]*\.json$``` [Test](https://regex101.com/?regex=%5E%5BA-Za-z0-9_%5D%5BA-Za-z0-9_.+-%5D%2A%5C.json%24) |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_expected_revision"></a>1.1.44. [Optional] Property root > oneOf > item 0 > request > expected_revision</strong>  

</summary>
<blockquote>

|              |                  |
| ------------ | ---------------- |
| **Type**     | `string or null` |
| **Required** | No               |

**Description:** Last revision observed by the editor. For a new stored workflow send null.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_target_type"></a>1.1.45. [Optional] Property root > oneOf > item 0 > request > target_type</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

**Description:** Registry type that owns the requested operation.

| Restrictions   |     |
| -------------- | --- |
| **Min length** | 1   |
| **Max length** | 256 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_connections"></a>1.1.46. [Optional] Property root > oneOf > item 0 > request > connections</strong>  

</summary>
<blockquote>

|                           |                         |
| ------------------------- | ----------------------- |
| **Type**                  | `object`                |
| **Required**              | No                      |
| **Additional properties** | Not allowed             |
| **Defined in**            | #/$defs/fileConnections |

<details>
<summary>
<strong> <a id="oneOf_i0_request_connections_inputs"></a>1.1.46.1. [Required] Property root > oneOf > item 0 > request > connections > inputs</strong>  

</summary>
<blockquote>

|                           |                                                                                                                  |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| **Type**                  | `object`                                                                                                         |
| **Required**              | Yes                                                                                                              |
| **Additional properties** | [Each additional property must conform to the schema](#oneOf_i0_request_connections_inputs_additionalProperties) |
| **Defined in**            | #/$defs/filePeers                                                                                                |

**Description:** Connected upstream peers keyed by the target input port ID.

<details>
<summary>
<strong> <a id="oneOf_i0_request_connections_inputs_additionalProperties"></a>1.1.46.1.1. Property root > oneOf > item 0 > request > connections > inputs > additionalProperties</strong>  

</summary>
<blockquote>

|              |                   |
| ------------ | ----------------- |
| **Type**     | `array of object` |
| **Required** | No                |

|                      | Array restrictions |
| -------------------- | ------------------ |
| **Min items**        | N/A                |
| **Max items**        | N/A                |
| **Items unicity**    | False              |
| **Additional items** | False              |
| **Tuple validation** | See below          |

| Each item of this array must be                                                               | Description |
| --------------------------------------------------------------------------------------------- | ----------- |
| [additionalProperties items](#oneOf_i0_request_connections_inputs_additionalProperties_items) | -           |

###### <a id="autogenerated_heading_79"></a>1.1.46.1.1.1. root > oneOf > item 0 > request > connections > inputs > additionalProperties > additionalProperties items

|                           |             |
| ------------------------- | ----------- |
| **Type**                  | `object`    |
| **Required**              | No          |
| **Additional properties** | Not allowed |

<details>
<summary>
<strong> <a id="oneOf_i0_request_connections_inputs_additionalProperties_items_type"></a>1.1.46.1.1.1.1. [Required] Property root > oneOf > item 0 > request > connections > inputs > additionalProperties > additionalProperties items > type</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | Yes      |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_connections_inputs_additionalProperties_items_configuration"></a>1.1.46.1.1.1.2. [Optional] Property root > oneOf > item 0 > request > connections > inputs > additionalProperties > additionalProperties items > configuration</strong>  

</summary>
<blockquote>

**Title:** parameters

|                           |                                                                                                                      |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| **Type**                  | `object`                                                                                                             |
| **Required**              | No                                                                                                                   |
| **Additional properties** | Any type allowed                                                                                                     |
| **Same definition as**    | [configuration](#oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_configuration) |

**Description:** The parameter tree the editor reads and writes: sections of entries in deal.II's full JSON form, every value a string. deal.II alias entries and its compressed `Short` JSON form are outside this tree.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_connections_inputs_additionalProperties_items_bound"></a>1.1.46.1.1.1.3. [Optional] Property root > oneOf > item 0 > request > connections > inputs > additionalProperties > additionalProperties items > bound</strong>  

</summary>
<blockquote>

|              |           |
| ------------ | --------- |
| **Type**     | `boolean` |
| **Required** | No        |

</blockquote>
</details>

</blockquote>
</details>

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_connections_outputs"></a>1.1.46.2. [Required] Property root > oneOf > item 0 > request > connections > outputs</strong>  

</summary>
<blockquote>

|                           |                                                                                                                  |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| **Type**                  | `object`                                                                                                         |
| **Required**              | Yes                                                                                                              |
| **Additional properties** | [Each additional property must conform to the schema](#oneOf_i0_request_connections_inputs_additionalProperties) |
| **Same definition as**    | [inputs](#oneOf_i0_request_connections_inputs)                                                                   |

**Description:** Connected downstream peers keyed by the target output port ID.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_connections_file_inputs"></a>1.1.46.3. [Optional] Property root > oneOf > item 0 > request > connections > file_inputs</strong>  

</summary>
<blockquote>

|                        |                                                                                                                    |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------ |
| **Type**               | `array`                                                                                                            |
| **Required**           | No                                                                                                                 |
| **Same definition as** | [file_inputs](#oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_file_inputs) |

**Description:** Ordered file roles. port_id identifies the endpoint independently of position.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_connections_file_outputs"></a>1.1.46.4. [Optional] Property root > oneOf > item 0 > request > connections > file_outputs</strong>  

</summary>
<blockquote>

|                        |                                                                                                                    |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------ |
| **Type**               | `array`                                                                                                            |
| **Required**           | No                                                                                                                 |
| **Same definition as** | [file_inputs](#oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_file_inputs) |

**Description:** Ordered file roles. port_id identifies the endpoint independently of position.

</blockquote>
</details>

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_resource_id"></a>1.1.47. [Optional] Property root > oneOf > item 0 > request > resource_id</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

**Description:** Opaque identifier supplied by the backend for an editable resource.

| Restrictions   |      |
| -------------- | ---- |
| **Min length** | 1    |
| **Max length** | 1024 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_parameters"></a>1.1.48. [Optional] Property root > oneOf > item 0 > request > parameters</strong>  

</summary>
<blockquote>

**Title:** parameters

|                           |                                                                                                                      |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| **Type**                  | `object`                                                                                                             |
| **Required**              | No                                                                                                                   |
| **Additional properties** | Any type allowed                                                                                                     |
| **Same definition as**    | [configuration](#oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_configuration) |

**Description:** The parameter tree the editor reads and writes: sections of entries in deal.II's full JSON form, every value a string. deal.II alias entries and its compressed `Short` JSON form are outside this tree.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_request_key"></a>1.1.49. [Optional] Property root > oneOf > item 0 > request > request_key</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

**Description:** Client-generated key reused when retrying the same submission. See [Validate and submit](../workflow-contract-v1.md#validate-and-submit).

| Restrictions   |     |
| -------------- | --- |
| **Min length** | 1   |
| **Max length** | 200 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_node_path"></a>1.1.50. [Optional] Property root > oneOf > item 0 > request > node_path</strong>  

</summary>
<blockquote>

|                |                   |
| -------------- | ----------------- |
| **Type**       | `array of string` |
| **Required**   | No                |
| **Defined in** | #/$defs/nodePath  |

|                      | Array restrictions |
| -------------------- | ------------------ |
| **Min items**        | 1                  |
| **Max items**        | N/A                |
| **Items unicity**    | False              |
| **Additional items** | False              |
| **Tuple validation** | See below          |

| Each item of this array must be                      | Description |
| ---------------------------------------------------- | ----------- |
| [node_path items](#oneOf_i0_request_node_path_items) | -           |

##### <a id="autogenerated_heading_80"></a>1.1.50.1. root > oneOf > item 0 > request > node_path > node_path items

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_backend_profile"></a>1.2. [Required] Property root > oneOf > item 0 > backend_profile</strong>  

</summary>
<blockquote>

**Title:** Backend settings document

|                           |                                                                                                   |
| ------------------------- | ------------------------------------------------------------------------------------------------- |
| **Type**                  | `object`                                                                                          |
| **Required**              | Yes                                                                                               |
| **Additional properties** | Not allowed                                                                                       |
| **Same definition as**    | [document](#oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document) |

**Description:** A backend settings profile: the identity of the backend it targets and its root parameter tree, such as the file passed as `--configuration CONFIG_FILE`.

</blockquote>
</details>

</blockquote>
<blockquote>

## <a id="oneOf_i1"></a>2. Property `root > oneOf > request`

|                           |                              |
| ------------------------- | ---------------------------- |
| **Type**                  | `combining`                  |
| **Required**              | No                           |
| **Additional properties** | Not allowed                  |
| **Same definition as**    | [request](#oneOf_i0_request) |

</blockquote>
<blockquote>

## <a id="oneOf_i2"></a>3. Property `root > oneOf > response`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `combining`      |
| **Required**              | No               |
| **Additional properties** | Not allowed      |
| **Defined in**            | #/$defs/response |

<blockquote>

| One of(Option)               |
| ---------------------------- |
| [item 0](#oneOf_i2_oneOf_i0) |
| [item 1](#oneOf_i2_oneOf_i1) |

<blockquote>

### <a id="oneOf_i2_oneOf_i0"></a>3.1. Property `root > oneOf > item 2 > oneOf > item 0`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `combining`      |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

#### <a id="autogenerated_heading_81"></a>3.1.1. Must **not** be

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

##### <a id="autogenerated_heading_82"></a>3.1.1.1. The following properties are required
* result

#### <a id="autogenerated_heading_83"></a>3.1.2. The following properties are required
* error

</blockquote>
<blockquote>

### <a id="oneOf_i2_oneOf_i1"></a>3.2. Property `root > oneOf > item 2 > oneOf > item 1`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `combining`      |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

<blockquote>

| One of(Option)                          |
| --------------------------------------- |
| [item 0](#oneOf_i2_oneOf_i1_oneOf_i0)   |
| [item 1](#oneOf_i2_oneOf_i1_oneOf_i1)   |
| [item 2](#oneOf_i2_oneOf_i1_oneOf_i2)   |
| [item 3](#oneOf_i2_oneOf_i1_oneOf_i3)   |
| [item 4](#oneOf_i2_oneOf_i1_oneOf_i4)   |
| [item 5](#oneOf_i2_oneOf_i1_oneOf_i5)   |
| [item 6](#oneOf_i2_oneOf_i1_oneOf_i6)   |
| [item 7](#oneOf_i2_oneOf_i1_oneOf_i7)   |
| [item 8](#oneOf_i2_oneOf_i1_oneOf_i8)   |
| [item 9](#oneOf_i2_oneOf_i1_oneOf_i9)   |
| [item 10](#oneOf_i2_oneOf_i1_oneOf_i10) |
| [item 11](#oneOf_i2_oneOf_i1_oneOf_i11) |
| [item 12](#oneOf_i2_oneOf_i1_oneOf_i12) |
| [item 13](#oneOf_i2_oneOf_i1_oneOf_i13) |
| [item 14](#oneOf_i2_oneOf_i1_oneOf_i14) |
| [item 15](#oneOf_i2_oneOf_i1_oneOf_i15) |
| [item 16](#oneOf_i2_oneOf_i1_oneOf_i16) |
| [item 17](#oneOf_i2_oneOf_i1_oneOf_i17) |

<blockquote>

#### <a id="oneOf_i2_oneOf_i1_oneOf_i0"></a>3.2.1. Property `root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_operation"></a>3.2.1.1. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > operation</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | No      |

Specific value: `"describe"`

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result"></a>3.2.1.2. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result</strong>  

</summary>
<blockquote>

**Title:** registry

|                           |                                                                                                                |
| ------------------------- | -------------------------------------------------------------------------------------------------------------- |
| **Type**                  | `object`                                                                                                       |
| **Required**              | No                                                                                                             |
| **Additional properties** | [Each additional property must conform to the schema](#oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties) |
| **Defined in**            | registry.schema.json                                                                                           |

**Description:** Node definitions a backend offers, keyed by `type`. Keys starting with `__` carry registry metadata.

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend"></a>3.2.1.2.1. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend</strong>  

</summary>
<blockquote>

|                           |                                           |
| ------------------------- | ----------------------------------------- |
| **Type**                  | `combining`                               |
| **Required**              | No                                        |
| **Additional properties** | Any type allowed                          |
| **Defined in**            | common.schema.json#/$defs/registryBackend |

**Description:** Header a backend writes under the registry's `__backend` key.

<blockquote>

| All of(Requirement)                                             |
| --------------------------------------------------------------- |
| [item 0](#oneOf_i2_oneOf_i1_oneOf_i0_result___backend_allOf_i0) |
| [item 1](#oneOf_i2_oneOf_i1_oneOf_i0_result___backend_allOf_i1) |
| [item 2](#oneOf_i2_oneOf_i1_oneOf_i0_result___backend_allOf_i2) |

<blockquote>

###### <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_allOf_i0"></a>3.2.1.2.1.1. Property `root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > allOf > item 0`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_84"></a>3.2.1.2.1.1.1. If (operations = null)

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_allOf_i0_then_operations"></a>3.2.1.2.1.1.1.1. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > allOf > item 0 > then > operations</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `combining`      |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

<blockquote>

| All of(Requirement)                                                                      |
| ---------------------------------------------------------------------------------------- |
| [item 0](#oneOf_i2_oneOf_i1_oneOf_i0_result___backend_allOf_i0_then_operations_allOf_i0) |
| [item 1](#oneOf_i2_oneOf_i1_oneOf_i0_result___backend_allOf_i0_then_operations_allOf_i1) |
| [item 2](#oneOf_i2_oneOf_i1_oneOf_i0_result___backend_allOf_i0_then_operations_allOf_i2) |

<blockquote>

###### <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_allOf_i0_then_operations_allOf_i0"></a>3.2.1.2.1.1.1.1.1. Property `root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > allOf > item 0 > then > operations > allOf > item 0`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

</blockquote>
<blockquote>

###### <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_allOf_i0_then_operations_allOf_i1"></a>3.2.1.2.1.1.1.1.2. Property `root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > allOf > item 0 > then > operations > allOf > item 1`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

</blockquote>
<blockquote>

###### <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_allOf_i0_then_operations_allOf_i2"></a>3.2.1.2.1.1.1.1.3. Property `root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > allOf > item 0 > then > operations > allOf > item 2`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

</blockquote>

</blockquote>

</blockquote>
</details>

</blockquote>
<blockquote>

###### <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_allOf_i1"></a>3.2.1.2.1.2. Property `root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > allOf > item 1`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_85"></a>3.2.1.2.1.2.1. If (operations = null)

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_86"></a>3.2.1.2.1.2.1.1. If (operations = null)

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_87"></a>3.2.1.2.1.2.1.1.1. The following properties are required
* configuration

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_allOf_i1_then_then_configuration_digest"></a>3.2.1.2.1.2.1.1.2. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > allOf > item 1 > then > then > configuration_digest</strong>  

</summary>
<blockquote>

|                        |                                                                                               |
| ---------------------- | --------------------------------------------------------------------------------------------- |
| **Type**               | `string`                                                                                      |
| **Required**           | No                                                                                            |
| **Same definition as** | [digest](#oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_digest) |

**Description:** SHA-256 digest. Protocol v1 hashes the RFC 8785 canonical JSON representation.

</blockquote>
</details>

###### <a id="autogenerated_heading_88"></a>3.2.1.2.1.2.1.2. Else (i.e.  operations != null)

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `combining`      |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_89"></a>3.2.1.2.1.2.1.2.1. Must **not** be

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `combining`      |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

<blockquote>

| Any of(Option)                                                                         |
| -------------------------------------------------------------------------------------- |
| [item 0](#oneOf_i2_oneOf_i1_oneOf_i0_result___backend_allOf_i1_then_else_not_anyOf_i0) |
| [item 1](#oneOf_i2_oneOf_i1_oneOf_i0_result___backend_allOf_i1_then_else_not_anyOf_i1) |
| [item 2](#oneOf_i2_oneOf_i1_oneOf_i0_result___backend_allOf_i1_then_else_not_anyOf_i2) |

<blockquote>

###### <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_allOf_i1_then_else_not_anyOf_i0"></a>3.2.1.2.1.2.1.2.1.1. Property `root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > allOf > item 1 > then > else > not > anyOf > item 0`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_90"></a>3.2.1.2.1.2.1.2.1.1.1. The following properties are required
* configuration

</blockquote>
<blockquote>

###### <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_allOf_i1_then_else_not_anyOf_i1"></a>3.2.1.2.1.2.1.2.1.2. Property `root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > allOf > item 1 > then > else > not > anyOf > item 1`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_91"></a>3.2.1.2.1.2.1.2.1.2.1. The following properties are required
* configuration_file

</blockquote>
<blockquote>

###### <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_allOf_i1_then_else_not_anyOf_i2"></a>3.2.1.2.1.2.1.2.1.3. Property `root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > allOf > item 1 > then > else > not > anyOf > item 2`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_92"></a>3.2.1.2.1.2.1.2.1.3.1. The following properties are required
* configuration_section_renames

</blockquote>

</blockquote>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_allOf_i1_then_else_configuration_digest"></a>3.2.1.2.1.2.1.2.2. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > allOf > item 1 > then > else > configuration_digest</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | No      |

Specific value: `""`

</blockquote>
</details>

###### <a id="autogenerated_heading_93"></a>3.2.1.2.1.2.1.3. The following properties are required
* configuration_digest

</blockquote>
<blockquote>

###### <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_allOf_i2"></a>3.2.1.2.1.3. Property `root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > allOf > item 2`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_94"></a>3.2.1.2.1.3.1. If (operations = null)

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_95"></a>3.2.1.2.1.3.1.1. The following properties are required
* configuration_digest
* registry_digest

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_allOf_i2_then_operations"></a>3.2.1.2.1.3.1.2. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > allOf > item 2 > then > operations</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `combining`      |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

<blockquote>

| All of(Requirement)                                                                      |
| ---------------------------------------------------------------------------------------- |
| [item 0](#oneOf_i2_oneOf_i1_oneOf_i0_result___backend_allOf_i2_then_operations_allOf_i0) |
| [item 1](#oneOf_i2_oneOf_i1_oneOf_i0_result___backend_allOf_i2_then_operations_allOf_i1) |

<blockquote>

###### <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_allOf_i2_then_operations_allOf_i0"></a>3.2.1.2.1.3.1.2.1. Property `root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > allOf > item 2 > then > operations > allOf > item 0`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

</blockquote>
<blockquote>

###### <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_allOf_i2_then_operations_allOf_i1"></a>3.2.1.2.1.3.1.2.2. Property `root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > allOf > item 2 > then > operations > allOf > item 1`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

</blockquote>

</blockquote>

</blockquote>
</details>

</blockquote>

</blockquote>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_backend_id"></a>3.2.1.2.1.4. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document > backend > id</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | Yes      |

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_backend_plugin"></a>3.2.1.2.1.5. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document > backend > plugin</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

| Restrictions                      |                                                                                                                   |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| **Must match regular expression** | ```^[A-Za-z0-9][A-Za-z0-9_.-]*$``` [Test](https://regex101.com/?regex=%5E%5BA-Za-z0-9%5D%5BA-Za-z0-9_.-%5D%2A%24) |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_backend_version"></a>3.2.1.2.1.6. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document > backend > version</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

**Description:** Backend implementation version.

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_backend_plugins"></a>3.2.1.2.1.7. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document > backend > plugins</strong>  

</summary>
<blockquote>

|              |                   |
| ------------ | ----------------- |
| **Type**     | `array of object` |
| **Required** | No                |

|                      | Array restrictions |
| -------------------- | ------------------ |
| **Min items**        | N/A                |
| **Max items**        | N/A                |
| **Items unicity**    | False              |
| **Additional items** | False              |
| **Tuple validation** | See below          |

| Each item of this array must be                                                                                              | Description |
| ---------------------------------------------------------------------------------------------------------------------------- | ----------- |
| [plugins items](#oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_backend_plugins_items) | -           |

###### <a id="autogenerated_heading_96"></a>3.2.1.2.1.7.1. root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document > backend > plugins > plugins items

|                           |             |
| ------------------------- | ----------- |
| **Type**                  | `object`    |
| **Required**              | No          |
| **Additional properties** | Not allowed |

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_backend_plugins_items_id"></a>3.2.1.2.1.7.1.1. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document > backend > plugins > plugins items > id</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | Yes      |

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_backend_plugins_items_version"></a>3.2.1.2.1.7.1.2. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document > backend > plugins > plugins items > version</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_type_matching"></a>3.2.1.2.1.8. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > type_matching</strong>  

</summary>
<blockquote>

|              |                    |
| ------------ | ------------------ |
| **Type**     | `enum (of string)` |
| **Required** | No                 |

**Description:** Type identity rules within this scope. Defaults to exact public IDs.

Must be one of:
* "exact"
* "coral-cpp"
* "coral-python"

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_configuration"></a>3.2.1.2.1.9. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > configuration</strong>  

</summary>
<blockquote>

**Title:** parameters

|                           |                                                                                                                      |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| **Type**                  | `object`                                                                                                             |
| **Required**              | No                                                                                                                   |
| **Additional properties** | Any type allowed                                                                                                     |
| **Same definition as**    | [configuration](#oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_configuration) |

**Description:** Editable root parameter tree of the service. Present exactly when `operations` includes `configure`.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_configuration_schema"></a>3.2.1.2.1.10. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > configuration_schema</strong>  

</summary>
<blockquote>

|                |                             |
| -------------- | --------------------------- |
| **Type**       | `object or boolean`         |
| **Required**   | No                          |
| **Defined in** | #/$defs/configurationSchema |

**Description:** JSON Schema Draft 2020-12 applied to the full companion configuration parameter tree.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_unavailable_targets"></a>3.2.1.2.1.11. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > unavailable_targets</strong>  

</summary>
<blockquote>

|                           |                                                                                                                                              |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| **Type**                  | `object`                                                                                                                                     |
| **Required**              | No                                                                                                                                           |
| **Additional properties** | [Each additional property must conform to the schema](#oneOf_i2_oneOf_i1_oneOf_i0_result___backend_unavailable_targets_additionalProperties) |

**Description:** Configured targets omitted during discovery, keyed by type with an actionable diagnostic.

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_unavailable_targets_additionalProperties"></a>3.2.1.2.1.11.1. Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > unavailable_targets > additionalProperties</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_registry_digest"></a>3.2.1.2.1.12. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > registry_digest</strong>  

</summary>
<blockquote>

|                        |                                                                                               |
| ---------------------- | --------------------------------------------------------------------------------------------- |
| **Type**               | `string`                                                                                      |
| **Required**           | No                                                                                            |
| **Same definition as** | [digest](#oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_digest) |

**Description:** Identifies the published node definitions, independently of the configuration.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_configuration_digest"></a>3.2.1.2.1.13. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > configuration_digest</strong>  

</summary>
<blockquote>

|                           |                                                                |
| ------------------------- | -------------------------------------------------------------- |
| **Type**                  | `combining`                                                    |
| **Required**              | No                                                             |
| **Additional properties** | Any type allowed                                               |
| **Same definition as**    | [configuration_digest](#oneOf_i0_request_configuration_digest) |

**Description:** Digest of `configuration`, or the empty string when the service has no `configure`. Requests carry it unchanged: see [Operations and configuration](../workflow-contract-v1.md#operations-and-configuration).

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_workflow_configuration"></a>3.2.1.2.1.14. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > workflow_configuration</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | No      |

Specific value: `true`

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_configuration_file"></a>3.2.1.2.1.15. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > configuration_file</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | No      |

**Description:** The service accepts `--configuration CONFIG_FILE` before `exchange`. Only a service with `configure` declares it: see [Launching the backend](../workflow-contract-v1.md#launching-the-backend).

Specific value: `true`

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_operations"></a>3.2.1.2.1.16. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > operations</strong>  

</summary>
<blockquote>

|              |                   |
| ------------ | ----------------- |
| **Type**     | `array of string` |
| **Required** | No                |

**Description:** Requests the service accepts. Every service supports discovery. The list may name operations a client does not implement.

|                      | Array restrictions |
| -------------------- | ------------------ |
| **Min items**        | N/A                |
| **Max items**        | N/A                |
| **Items unicity**    | True               |
| **Additional items** | False              |
| **Tuple validation** | See below          |

| Each item of this array must be                                                   | Description |
| --------------------------------------------------------------------------------- | ----------- |
| [operations items](#oneOf_i2_oneOf_i1_oneOf_i0_result___backend_operations_items) | -           |

###### <a id="autogenerated_heading_97"></a>3.2.1.2.1.16.1. root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > operations > operations items

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

###### <a id="autogenerated_heading_98"></a>3.2.1.2.1.16.2. At least one of the items must be

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | No      |

Specific value: `"describe"`

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_workflow_locations"></a>3.2.1.2.1.17. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > workflow_locations</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `array` |
| **Required** | No      |

|                      | Array restrictions |
| -------------------- | ------------------ |
| **Min items**        | N/A                |
| **Max items**        | 64                 |
| **Items unicity**    | False              |
| **Additional items** | False              |
| **Tuple validation** | See below          |

| Each item of this array must be                                                           | Description |
| ----------------------------------------------------------------------------------------- | ----------- |
| [workflowLocation](#oneOf_i2_oneOf_i1_oneOf_i0_result___backend_workflow_locations_items) | -           |

###### <a id="autogenerated_heading_99"></a>3.2.1.2.1.17.1. root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > workflow_locations > workflowLocation

|                           |                          |
| ------------------------- | ------------------------ |
| **Type**                  | `object`                 |
| **Required**              | No                       |
| **Additional properties** | Not allowed              |
| **Defined in**            | #/$defs/workflowLocation |

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_workflow_locations_items_id"></a>3.2.1.2.1.17.1.1. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > workflow_locations > workflow_locations items > id</strong>  

</summary>
<blockquote>

|                        |                                              |
| ---------------------- | -------------------------------------------- |
| **Type**               | `string`                                     |
| **Required**           | Yes                                          |
| **Same definition as** | [location_id](#oneOf_i0_request_location_id) |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_workflow_locations_items_label"></a>3.2.1.2.1.17.1.2. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > workflow_locations > workflow_locations items > label</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | Yes      |

| Restrictions   |     |
| -------------- | --- |
| **Min length** | 1   |
| **Max length** | 120 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_workflow_locations_items_writable"></a>3.2.1.2.1.17.1.3. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > workflow_locations > workflow_locations items > writable</strong>  

</summary>
<blockquote>

|              |           |
| ------------ | --------- |
| **Type**     | `boolean` |
| **Required** | Yes       |

</blockquote>
</details>

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_configuration_section_renames"></a>3.2.1.2.1.18. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > configuration_section_renames</strong>  

</summary>
<blockquote>

|              |                   |
| ------------ | ----------------- |
| **Type**     | `array of object` |
| **Required** | No                |

|                      | Array restrictions |
| -------------------- | ------------------ |
| **Min items**        | N/A                |
| **Max items**        | 64                 |
| **Items unicity**    | False              |
| **Additional items** | False              |
| **Tuple validation** | See below          |

| Each item of this array must be                                                                                         | Description |
| ----------------------------------------------------------------------------------------------------------------------- | ----------- |
| [configuration_section_renames items](#oneOf_i2_oneOf_i1_oneOf_i0_result___backend_configuration_section_renames_items) | -           |

###### <a id="autogenerated_heading_100"></a>3.2.1.2.1.18.1. root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > configuration_section_renames > configuration_section_renames items

|                           |             |
| ------------------------- | ----------- |
| **Type**                  | `object`    |
| **Required**              | No          |
| **Additional properties** | Not allowed |

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_configuration_section_renames_items_path"></a>3.2.1.2.1.18.1.1. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > configuration_section_renames > configuration_section_renames items > path</strong>  

</summary>
<blockquote>

|              |                   |
| ------------ | ----------------- |
| **Type**     | `array of string` |
| **Required** | Yes               |

|                      | Array restrictions |
| -------------------- | ------------------ |
| **Min items**        | N/A                |
| **Max items**        | 32                 |
| **Items unicity**    | False              |
| **Additional items** | False              |
| **Tuple validation** | See below          |

| Each item of this array must be                                                                           | Description |
| --------------------------------------------------------------------------------------------------------- | ----------- |
| [path items](#oneOf_i2_oneOf_i1_oneOf_i0_result___backend_configuration_section_renames_items_path_items) | -           |

###### <a id="autogenerated_heading_101"></a>3.2.1.2.1.18.1.1.1. root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > configuration_section_renames > configuration_section_renames items > path > path items

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_configuration_section_renames_items_fixed_keys"></a>3.2.1.2.1.18.1.2. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > configuration_section_renames > configuration_section_renames items > fixed_keys</strong>  

</summary>
<blockquote>

|              |                   |
| ------------ | ----------------- |
| **Type**     | `array of string` |
| **Required** | No                |

|                      | Array restrictions |
| -------------------- | ------------------ |
| **Min items**        | N/A                |
| **Max items**        | N/A                |
| **Items unicity**    | True               |
| **Additional items** | False              |
| **Tuple validation** | See below          |

| Each item of this array must be                                                                                       | Description |
| --------------------------------------------------------------------------------------------------------------------- | ----------- |
| [fixed_keys items](#oneOf_i2_oneOf_i1_oneOf_i0_result___backend_configuration_section_renames_items_fixed_keys_items) | -           |

###### <a id="autogenerated_heading_102"></a>3.2.1.2.1.18.1.2.1. root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > configuration_section_renames > configuration_section_renames items > fixed_keys > fixed_keys items

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_configuration_section_renames_items_references"></a>3.2.1.2.1.18.1.3. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > configuration_section_renames > configuration_section_renames items > references</strong>  

</summary>
<blockquote>

|              |                  |
| ------------ | ---------------- |
| **Type**     | `array of array` |
| **Required** | No               |

|                      | Array restrictions |
| -------------------- | ------------------ |
| **Min items**        | N/A                |
| **Max items**        | N/A                |
| **Items unicity**    | False              |
| **Additional items** | False              |
| **Tuple validation** | See below          |

| Each item of this array must be                                                                                       | Description |
| --------------------------------------------------------------------------------------------------------------------- | ----------- |
| [references items](#oneOf_i2_oneOf_i1_oneOf_i0_result___backend_configuration_section_renames_items_references_items) | -           |

###### <a id="autogenerated_heading_103"></a>3.2.1.2.1.18.1.3.1. root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > configuration_section_renames > configuration_section_renames items > references > references items

|              |                   |
| ------------ | ----------------- |
| **Type**     | `array of string` |
| **Required** | No                |

|                      | Array restrictions |
| -------------------- | ------------------ |
| **Min items**        | 1                  |
| **Max items**        | 32                 |
| **Items unicity**    | False              |
| **Additional items** | False              |
| **Tuple validation** | See below          |

| Each item of this array must be                                                                                                   | Description |
| --------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| [references items items](#oneOf_i2_oneOf_i1_oneOf_i0_result___backend_configuration_section_renames_items_references_items_items) | -           |

###### <a id="autogenerated_heading_104"></a>3.2.1.2.1.18.1.3.1.1. root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > configuration_section_renames > configuration_section_renames items > references > references items > references items items

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_configuration_section_renames_items_key_pattern"></a>3.2.1.2.1.18.1.4. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > configuration_section_renames > configuration_section_renames items > key_pattern</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

| Restrictions   |     |
| -------------- | --- |
| **Min length** | 1   |
| **Max length** | 256 |

</blockquote>
</details>

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_features"></a>3.2.1.2.1.19. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > features</strong>  

</summary>
<blockquote>

|                        |                                                                           |
| ---------------------- | ------------------------------------------------------------------------- |
| **Type**               | `array of string`                                                         |
| **Required**           | No                                                                        |
| **Same definition as** | [required_features](#oneOf_i0_request_network_anyOf_i0_required_features) |

**Description:** Supported feature IDs, including optional service capabilities such as configure_validation.

</blockquote>
</details>

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_name"></a>3.2.1.2.2. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend_name</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

**Description:** Backend name CORAL writes when its registry header is switched on.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties"></a>3.2.1.2.3. Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > definition</strong>  

</summary>
<blockquote>

|                           |                    |
| ------------------------- | ------------------ |
| **Type**                  | `combining`        |
| **Required**              | No                 |
| **Additional properties** | Not allowed        |
| **Defined in**            | #/$defs/definition |

<blockquote>

| All of(Requirement)                                                        |
| -------------------------------------------------------------------------- |
| [item 0](#oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_allOf_i0) |
| [item 1](#oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_allOf_i1) |
| [item 2](#oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_allOf_i2) |
| [item 3](#oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_allOf_i3) |
| [item 4](#oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_allOf_i4) |
| [item 5](#oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_allOf_i5) |
| [item 6](#oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_allOf_i6) |

<blockquote>

###### <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_allOf_i0"></a>3.2.1.2.3.1. Property `root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > allOf > item 0`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_105"></a>3.2.1.2.3.1.1. If (selection_source = null)

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_allOf_i0_then_value"></a>3.2.1.2.3.1.1.1. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > allOf > item 0 > then > value</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | Yes      |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_allOf_i0_then_inputs"></a>3.2.1.2.3.1.1.2. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > allOf > item 0 > then > inputs</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_allOf_i0_then_outputs"></a>3.2.1.2.3.1.1.3. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > allOf > item 0 > then > outputs</strong>  

</summary>
<blockquote>

|                           |                                                                                                                                                           |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Type**                  | `object`                                                                                                                                                  |
| **Required**              | No                                                                                                                                                        |
| **Additional properties** | [Each additional property must conform to the schema](#oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_allOf_i0_then_outputs_additionalProperties) |

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_allOf_i0_then_outputs_additionalProperties"></a>3.2.1.2.3.1.1.3.1. Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > allOf > item 0 > then > outputs > additionalProperties</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_allOf_i0_then_outputs_additionalProperties_type"></a>3.2.1.2.3.1.1.3.1.1. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > allOf > item 0 > then > outputs > additionalProperties > type</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | No      |

Specific value: `"selection"`

</blockquote>
</details>

</blockquote>
</details>

</blockquote>
</details>

</blockquote>
<blockquote>

###### <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_allOf_i1"></a>3.2.1.2.3.2. Property `root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > allOf > item 1`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_106"></a>3.2.1.2.3.2.1. If (configuration_exposable = true)

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_107"></a>3.2.1.2.3.2.1.1. The following properties are required
* configuration

</blockquote>
<blockquote>

###### <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_allOf_i2"></a>3.2.1.2.3.3. Property `root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > allOf > item 2`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_108"></a>3.2.1.2.3.3.1. If (workflow_inputs = true)

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_allOf_i2_then_node_type"></a>3.2.1.2.3.3.1.1. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > allOf > item 2 > then > node_type</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | Yes     |

Specific value: `"network"`

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_allOf_i2_then_value"></a>3.2.1.2.3.3.1.2. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > allOf > item 2 > then > value</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | Yes              |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_109"></a>3.2.1.2.3.3.1.2.1. The following properties are required
* registry

</blockquote>
</details>

</blockquote>
<blockquote>

###### <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_allOf_i3"></a>3.2.1.2.3.4. Property `root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > allOf > item 3`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_110"></a>3.2.1.2.3.4.1. If (node_type = "network")

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_allOf_i3_then_value"></a>3.2.1.2.3.4.1.1. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > allOf > item 3 > then > value</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `combining`      |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

<blockquote>

| Any of(Option)                                                                                 |
| ---------------------------------------------------------------------------------------------- |
| [item 0](#oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_allOf_i3_then_value_anyOf_i0) |
| [item 1](#oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_allOf_i3_then_value_anyOf_i1) |

<blockquote>

###### <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_allOf_i3_then_value_anyOf_i0"></a>3.2.1.2.3.4.1.1.1. Property `root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > allOf > item 3 > then > value > anyOf > item 0`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

</blockquote>
<blockquote>

###### <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_allOf_i3_then_value_anyOf_i1"></a>3.2.1.2.3.4.1.1.2. Property `root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > allOf > item 3 > then > value > anyOf > item 1`

|                           |             |
| ------------------------- | ----------- |
| **Type**                  | `object`    |
| **Required**              | No          |
| **Additional properties** | Not allowed |

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_allOf_i3_then_value_anyOf_i1_registry"></a>3.2.1.2.3.4.1.1.2.1. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > allOf > item 3 > then > value > anyOf > item 1 > registry</strong>  

</summary>
<blockquote>

**Title:** registry

|                           |                                                                                                                |
| ------------------------- | -------------------------------------------------------------------------------------------------------------- |
| **Type**                  | `object`                                                                                                       |
| **Required**              | Yes                                                                                                            |
| **Additional properties** | [Each additional property must conform to the schema](#oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties) |
| **Same definition as**    | [result](#oneOf_i2_oneOf_i1_oneOf_i0_result)                                                                   |

**Description:** Node definitions a backend offers, keyed by `type`. Keys starting with `__` carry registry metadata.

</blockquote>
</details>

</blockquote>

</blockquote>

</blockquote>
</details>

###### <a id="autogenerated_heading_111"></a>3.2.1.2.3.4.2. Else (i.e.  node_type != "network")

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_allOf_i3_else_value"></a>3.2.1.2.3.4.2.1. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > allOf > item 3 > else > value</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

</blockquote>
</details>

</blockquote>
<blockquote>

###### <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_allOf_i4"></a>3.2.1.2.3.5. Property `root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > allOf > item 4`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_112"></a>3.2.1.2.3.5.1. If (configuration_preview = null)

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_113"></a>3.2.1.2.3.5.1.1. The following properties are required
* configuration

</blockquote>
<blockquote>

###### <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_allOf_i5"></a>3.2.1.2.3.6. Property `root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > allOf > item 5`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_114"></a>3.2.1.2.3.6.1. If (path_source = null)

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_115"></a>3.2.1.2.3.6.1.1. The following properties are required
* configuration

</blockquote>
<blockquote>

###### <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_allOf_i6"></a>3.2.1.2.3.7. Property `root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > allOf > item 6`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_116"></a>3.2.1.2.3.7.1. If (supports_run_when = true)

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_117"></a>3.2.1.2.3.7.1.1. The following properties are required
* configuration

</blockquote>

</blockquote>###### <a id="autogenerated_heading_118"></a>3.2.1.2.3.8. Must **not** be

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_119"></a>3.2.1.2.3.8.1. The following properties are required
* arguments

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_type"></a>3.2.1.2.3.9. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > type</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | Yes      |

**Description:** Stable case-sensitive type ID within the owning scope.

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_extensions"></a>3.2.1.2.3.10. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > extensions</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

**Description:** Optional backend-specific metadata keyed by namespace.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_node_type"></a>3.2.1.2.3.11. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > node_type</strong>  

</summary>
<blockquote>

|                        |                                                                                               |
| ---------------------- | --------------------------------------------------------------------------------------------- |
| **Type**               | `enum (of string)`                                                                            |
| **Required**           | No                                                                                            |
| **Same definition as** | [node_type](#oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_node_type) |

**Description:** Rendering hint for a node. Backends identify a node by its `type`, never by `node_type`.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_inputs"></a>3.2.1.2.3.12. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > inputs</strong>  

</summary>
<blockquote>

|                           |                                                                                                                                            |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| **Type**                  | `object`                                                                                                                                   |
| **Required**              | Yes                                                                                                                                        |
| **Additional properties** | [Each additional property must conform to the schema](#oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_inputs_additionalProperties) |
| **Defined in**            | #/$defs/ports                                                                                                                              |

**Description:** Input ports declared by this type.

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_inputs_additionalProperties"></a>3.2.1.2.3.12.1. Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > inputs > publicPort</strong>  

</summary>
<blockquote>

|                           |                                                                                                                                                                                                                                           |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Type**                  | `object`                                                                                                                                                                                                                                  |
| **Required**              | No                                                                                                                                                                                                                                        |
| **Additional properties** | Not allowed                                                                                                                                                                                                                               |
| **Same definition as**    | [oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_inputs_additionalProperties](#oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_inputs_additionalProperties) |

</blockquote>
</details>

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_outputs"></a>3.2.1.2.3.13. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > outputs</strong>  

</summary>
<blockquote>

|                           |                                                                                                                                            |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| **Type**                  | `object`                                                                                                                                   |
| **Required**              | Yes                                                                                                                                        |
| **Additional properties** | [Each additional property must conform to the schema](#oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_inputs_additionalProperties) |
| **Same definition as**    | [inputs](#oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_inputs)                                                                   |

**Description:** Output ports declared by this type.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_selection_source"></a>3.2.1.2.3.14. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > selection_source</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | No      |

**Description:** A selection literal. Its instance owns choices and value.

Specific value: `true`

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_name"></a>3.2.1.2.3.15. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > name</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_value"></a>3.2.1.2.3.16. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > value</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

**Description:** Default literal or embedded registry of a backend node.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_display_name"></a>3.2.1.2.3.17. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > display_name</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_palette_section"></a>3.2.1.2.3.18. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > palette_section</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

**Description:** Optional visual section in the node palette, independent of the node's class or overload family.

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_palette_subsection"></a>3.2.1.2.3.19. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > palette_subsection</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

**Description:** Optional group within the node's palette section or class, such as the name of its execution host.

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_variant_name"></a>3.2.1.2.3.20. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > variant_name</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_overload_group"></a>3.2.1.2.3.21. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > overload_group</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_operation"></a>3.2.1.2.3.22. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > operation</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_class_name"></a>3.2.1.2.3.23. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > class_name</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_method_name"></a>3.2.1.2.3.24. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > method_name</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_scalar"></a>3.2.1.2.3.25. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > scalar</strong>  

</summary>
<blockquote>

|              |                    |
| ------------ | ------------------ |
| **Type**     | `enum (of string)` |
| **Required** | No                 |

**Description:** Editable scalar representation. The wire type is the port type ID.

Must be one of:
* "string"
* "integer"
* "number"
* "boolean"

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_output_type"></a>3.2.1.2.3.26. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > output_type</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_description"></a>3.2.1.2.3.27. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > description</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_base"></a>3.2.1.2.3.28. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > base</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

**Description:** Single base type written by older CORAL releases.

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_bases"></a>3.2.1.2.3.29. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > bases</strong>  

</summary>
<blockquote>

|                        |                                                                                                                                 |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| **Type**               | `array of string`                                                                                                               |
| **Required**           | No                                                                                                                              |
| **Same definition as** | [replace](#oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_dynamic_ports_inputs_replace) |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_derived"></a>3.2.1.2.3.30. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > derived</strong>  

</summary>
<blockquote>

|                        |                                                                                                                                 |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| **Type**               | `array of string`                                                                                                               |
| **Required**           | No                                                                                                                              |
| **Same definition as** | [replace](#oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_dynamic_ports_inputs_replace) |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_configuration"></a>3.2.1.2.3.31. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > configuration</strong>  

</summary>
<blockquote>

**Title:** parameters

|                           |                                                                                                                      |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| **Type**                  | `object`                                                                                                             |
| **Required**              | No                                                                                                                   |
| **Additional properties** | Any type allowed                                                                                                     |
| **Same definition as**    | [configuration](#oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_configuration) |

**Description:** Editor template for instance settings. A canonical workflow saves explicit values and exposures separately.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_configuration_schema"></a>3.2.1.2.3.32. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > configuration_schema</strong>  

</summary>
<blockquote>

|                        |                                                                                           |
| ---------------------- | ----------------------------------------------------------------------------------------- |
| **Type**               | `object or boolean`                                                                       |
| **Required**           | No                                                                                        |
| **Same definition as** | [configuration_schema](#oneOf_i2_oneOf_i1_oneOf_i0_result___backend_configuration_schema) |

**Description:** JSON Schema Draft 2020-12 applied to the full companion configuration parameter tree.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_parameter_resource"></a>3.2.1.2.3.33. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > parameter_resource</strong>  

</summary>
<blockquote>

|                           |                                             |
| ------------------------- | ------------------------------------------- |
| **Type**                  | `object`                                    |
| **Required**              | No                                          |
| **Additional properties** | Not allowed                                 |
| **Defined in**            | common.schema.json#/$defs/parameterResource |

**Description:** Backend-owned resource that may be edited independently of the workflow instance.

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_parameter_resource_target_type"></a>3.2.1.2.3.33.1. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > parameter_resource > target_type</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | Yes      |

**Description:** Type that owns the resource. It can differ from the visible node type.

| Restrictions   |     |
| -------------- | --- |
| **Min length** | 1   |
| **Max length** | 256 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_parameter_resource_resource_id"></a>3.2.1.2.3.33.2. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > parameter_resource > resource_id</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | Yes      |

**Description:** Opaque resource identifier supplied to read and write operations.

| Restrictions   |      |
| -------------- | ---- |
| **Min length** | 1    |
| **Max length** | 1024 |

</blockquote>
</details>

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_dynamic_ports"></a>3.2.1.2.3.34. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > dynamic_ports</strong>  

</summary>
<blockquote>

|                           |                                                                                                                        |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| **Type**                  | `object`                                                                                                               |
| **Required**              | No                                                                                                                     |
| **Additional properties** | Not allowed                                                                                                            |
| **Same definition as**    | [dynamic_ports](#oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_dynamic_ports) |

**Description:** Per-instance port families offered by this node. An omitted direction cannot be edited.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_supports_run_when"></a>3.2.1.2.3.35. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > supports_run_when</strong>  

</summary>
<blockquote>

|              |           |
| ------------ | --------- |
| **Type**     | `boolean` |
| **Required** | No        |

**Description:** Offers a configuration-based execution condition in the stage editor. Defaults to false.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_configuration_exposable"></a>3.2.1.2.3.36. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > configuration_exposable</strong>  

</summary>
<blockquote>

|              |           |
| ------------ | --------- |
| **Type**     | `boolean` |
| **Required** | No        |

**Description:** Configuration fields may be exposed as ports. Defaults to false.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_file_outputs"></a>3.2.1.2.3.37. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > file_outputs</strong>  

</summary>
<blockquote>

|                        |                                                                                                                    |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------ |
| **Type**               | `array`                                                                                                            |
| **Required**           | No                                                                                                                 |
| **Same definition as** | [file_inputs](#oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_file_inputs) |

**Description:** Ordered file roles. port_id identifies the endpoint independently of position.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_file_inputs"></a>3.2.1.2.3.38. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > file_inputs</strong>  

</summary>
<blockquote>

|                        |                                                                                                                    |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------ |
| **Type**               | `array`                                                                                                            |
| **Required**           | No                                                                                                                 |
| **Same definition as** | [file_inputs](#oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_file_inputs) |

**Description:** Ordered file roles. port_id identifies the endpoint independently of position.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_file_references"></a>3.2.1.2.3.39. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > file_references</strong>  

</summary>
<blockquote>

|                           |                                          |
| ------------------------- | ---------------------------------------- |
| **Type**                  | `object`                                 |
| **Required**              | No                                       |
| **Additional properties** | Not allowed                              |
| **Defined in**            | common.schema.json#/$defs/fileReferences |

**Description:** On delegated workflows, templates for inserting a connected File into a child string. Each template surrounds one {id} with literal delimiters.

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_file_references_file_type"></a>3.2.1.2.3.39.1. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > file_references > file_type</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | Yes      |

**Description:** Wire type of the ports participating in file reference resolution.

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_file_references_input_directory"></a>3.2.1.2.3.39.2. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > file_references > input_directory</strong>  

</summary>
<blockquote>

|                |                               |
| -------------- | ----------------------------- |
| **Type**       | `string`                      |
| **Required**   | No                            |
| **Defined in** | #/$defs/fileReferenceTemplate |

| Restrictions                      |                                                                                                                                                                                             |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Must match regular expression** | ```^(?:(?!\{id\}).)+\{id\}(?:(?!\{id\}).)+$``` [Test](https://regex101.com/?regex=%5E%28%3F%3A%28%3F%21%5C%7Bid%5C%7D%29.%29%2B%5C%7Bid%5C%7D%28%3F%3A%28%3F%21%5C%7Bid%5C%7D%29.%29%2B%24) |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_file_references_inputs"></a>3.2.1.2.3.39.3. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > file_references > inputs</strong>  

</summary>
<blockquote>

|                        |                                                                                                            |
| ---------------------- | ---------------------------------------------------------------------------------------------------------- |
| **Type**               | `string`                                                                                                   |
| **Required**           | Yes                                                                                                        |
| **Same definition as** | [input_directory](#oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_file_references_input_directory) |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_file_references_outputs"></a>3.2.1.2.3.39.4. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > file_references > outputs</strong>  

</summary>
<blockquote>

|                        |                                                                                                            |
| ---------------------- | ---------------------------------------------------------------------------------------------------------- |
| **Type**               | `string`                                                                                                   |
| **Required**           | Yes                                                                                                        |
| **Same definition as** | [input_directory](#oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_file_references_input_directory) |

</blockquote>
</details>

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_workflow_inputs"></a>3.2.1.2.3.40. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > workflow_inputs</strong>  

</summary>
<blockquote>

|              |           |
| ------------ | --------- |
| **Type**     | `boolean` |
| **Required** | No        |

**Description:** Forwards inputs from the embedded workflow. Defaults to false.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_hidden"></a>3.2.1.2.3.41. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > hidden</strong>  

</summary>
<blockquote>

|              |           |
| ------------ | --------- |
| **Type**     | `boolean` |
| **Required** | No        |

**Description:** Hide the type from the creation palette while keeping it available for existing graphs.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_configuration_preview"></a>3.2.1.2.3.42. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > configuration_preview</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | No      |

**Description:** Offer inherited configuration fields and a display message through resolve_files.

Specific value: `true`

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_path_source"></a>3.2.1.2.3.43. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > path_source</strong>  

</summary>
<blockquote>

|                           |                                      |
| ------------------------- | ------------------------------------ |
| **Type**                  | `object`                             |
| **Required**              | No                                   |
| **Additional properties** | Not allowed                          |
| **Defined in**            | common.schema.json#/$defs/pathSource |

**Description:** Preset for offering a node as a path source in the connection menu.

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_path_source_path"></a>3.2.1.2.3.43.1. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > path_source > path</strong>  

</summary>
<blockquote>

|              |                   |
| ------------ | ----------------- |
| **Type**     | `array of string` |
| **Required** | Yes               |

**Description:** Configuration path of the exposed string output.

|                      | Array restrictions |
| -------------------- | ------------------ |
| **Min items**        | 1                  |
| **Max items**        | N/A                |
| **Items unicity**    | False              |
| **Additional items** | False              |
| **Tuple validation** | See below          |

| Each item of this array must be                                                              | Description |
| -------------------------------------------------------------------------------------------- | ----------- |
| [path items](#oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_path_source_path_items) | -           |

###### <a id="autogenerated_heading_120"></a>3.2.1.2.3.43.1.1. root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > path_source > path > path items

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_path_source_configuration"></a>3.2.1.2.3.43.2. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > path_source > configuration</strong>  

</summary>
<blockquote>

**Title:** parameters

|                           |                                                                                                                      |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| **Type**                  | `object`                                                                                                             |
| **Required**              | No                                                                                                                   |
| **Additional properties** | Any type allowed                                                                                                     |
| **Same definition as**    | [configuration](#oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_configuration) |

**Description:** Optional fields applied over the node configuration when placed from the path menu.

</blockquote>
</details>

</blockquote>
</details>

</blockquote>
</details>

</blockquote>
</details>

</blockquote>
<blockquote>

#### <a id="oneOf_i2_oneOf_i1_oneOf_i1"></a>3.2.2. Property `root > oneOf > item 2 > oneOf > item 1 > oneOf > item 1`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i1_operation"></a>3.2.2.1. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 1 > operation</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | No      |

Specific value: `"discover_nodes"`

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i1_result"></a>3.2.2.2. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 1 > result</strong>  

</summary>
<blockquote>

|                           |             |
| ------------------------- | ----------- |
| **Type**                  | `object`    |
| **Required**              | No          |
| **Additional properties** | Not allowed |

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i1_result_scope"></a>3.2.2.2.1. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 1 > result > scope</strong>  

</summary>
<blockquote>

|                |                                  |
| -------------- | -------------------------------- |
| **Type**       | `string`                         |
| **Required**   | Yes                              |
| **Defined in** | #/$defs/request/properties/scope |

| Restrictions   |     |
| -------------- | --- |
| **Min length** | 1   |
| **Max length** | 256 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i1_result_scopes"></a>3.2.2.2.2. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 1 > result > scopes</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `array` |
| **Required** | Yes     |

|                      | Array restrictions |
| -------------------- | ------------------ |
| **Min items**        | 1                  |
| **Max items**        | N/A                |
| **Items unicity**    | True               |
| **Additional items** | False              |
| **Tuple validation** | See below          |

| Each item of this array must be                          | Description |
| -------------------------------------------------------- | ----------- |
| [scope](#oneOf_i2_oneOf_i1_oneOf_i1_result_scopes_items) | -           |

###### <a id="autogenerated_heading_121"></a>3.2.2.2.2.1. root > oneOf > item 2 > oneOf > item 1 > oneOf > item 1 > result > scopes > scope

|                        |                                                   |
| ---------------------- | ------------------------------------------------- |
| **Type**               | `string`                                          |
| **Required**           | No                                                |
| **Same definition as** | [scope](#oneOf_i2_oneOf_i1_oneOf_i1_result_scope) |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i1_result_truncated"></a>3.2.2.2.3. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 1 > result > truncated</strong>  

</summary>
<blockquote>

|              |           |
| ------------ | --------- |
| **Type**     | `boolean` |
| **Required** | No        |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i1_result_candidates"></a>3.2.2.2.4. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 1 > result > candidates</strong>  

</summary>
<blockquote>

|              |                   |
| ------------ | ----------------- |
| **Type**     | `array of object` |
| **Required** | Yes               |

|                      | Array restrictions |
| -------------------- | ------------------ |
| **Min items**        | N/A                |
| **Max items**        | N/A                |
| **Items unicity**    | False              |
| **Additional items** | False              |
| **Tuple validation** | See below          |

| Each item of this array must be                                         | Description |
| ----------------------------------------------------------------------- | ----------- |
| [candidates items](#oneOf_i2_oneOf_i1_oneOf_i1_result_candidates_items) | -           |

###### <a id="autogenerated_heading_122"></a>3.2.2.2.4.1. root > oneOf > item 2 > oneOf > item 1 > oneOf > item 1 > result > candidates > candidates items

|                           |             |
| ------------------------- | ----------- |
| **Type**                  | `object`    |
| **Required**              | No          |
| **Additional properties** | Not allowed |

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i1_result_candidates_items_id"></a>3.2.2.2.4.1.1. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 1 > result > candidates > candidates items > id</strong>  

</summary>
<blockquote>

|                |                                                |
| -------------- | ---------------------------------------------- |
| **Type**       | `string`                                       |
| **Required**   | Yes                                            |
| **Defined in** | #/$defs/request/properties/candidate_ids/items |

| Restrictions   |      |
| -------------- | ---- |
| **Min length** | 1    |
| **Max length** | 1024 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i1_result_candidates_items_label"></a>3.2.2.2.4.1.2. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 1 > result > candidates > candidates items > label</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | Yes      |

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i1_result_candidates_items_description"></a>3.2.2.2.4.1.3. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 1 > result > candidates > candidates items > description</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

</blockquote>
</details>

</blockquote>
</details>

</blockquote>
</details>

</blockquote>
<blockquote>

#### <a id="oneOf_i2_oneOf_i1_oneOf_i2"></a>3.2.3. Property `root > oneOf > item 2 > oneOf > item 1 > oneOf > item 2`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i2_operation"></a>3.2.3.1. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 2 > operation</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | No      |

Specific value: `"inspect_discovered_nodes"`

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i2_result"></a>3.2.3.2. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 2 > result</strong>  

</summary>
<blockquote>

|                           |             |
| ------------------------- | ----------- |
| **Type**                  | `object`    |
| **Required**              | No          |
| **Additional properties** | Not allowed |

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i2_result_instructions"></a>3.2.3.2.1. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 2 > result > instructions</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | Yes      |

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i2_result_configuration"></a>3.2.3.2.2. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 2 > result > configuration</strong>  

</summary>
<blockquote>

**Title:** parameters

|                           |                                                                                                                      |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| **Type**                  | `object`                                                                                                             |
| **Required**              | Yes                                                                                                                  |
| **Additional properties** | Any type allowed                                                                                                     |
| **Same definition as**    | [configuration](#oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_configuration) |

**Description:** The parameter tree the editor reads and writes: sections of entries in deal.II's full JSON form, every value a string. deal.II alias entries and its compressed `Short` JSON form are outside this tree.

</blockquote>
</details>

</blockquote>
</details>

</blockquote>
<blockquote>

#### <a id="oneOf_i2_oneOf_i1_oneOf_i3"></a>3.2.4. Property `root > oneOf > item 2 > oneOf > item 1 > oneOf > item 3`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i3_operation"></a>3.2.4.1. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 3 > operation</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | No      |

Specific value: `"configure"`

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i3_result"></a>3.2.4.2. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 3 > result</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `combining`      |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

<blockquote>

| One of(Option)                                                         |
| ---------------------------------------------------------------------- |
| [configurationValidation](#oneOf_i2_oneOf_i1_oneOf_i3_result_oneOf_i0) |
| [registry](#oneOf_i2_oneOf_i1_oneOf_i3_result_oneOf_i1)                |

<blockquote>

###### <a id="oneOf_i2_oneOf_i1_oneOf_i3_result_oneOf_i0"></a>3.2.4.2.1. Property `root > oneOf > item 2 > oneOf > item 1 > oneOf > item 3 > result > oneOf > configurationValidation`

|                           |                                 |
| ------------------------- | ------------------------------- |
| **Type**                  | `object`                        |
| **Required**              | No                              |
| **Additional properties** | Not allowed                     |
| **Defined in**            | #/$defs/configurationValidation |

###### <a id="autogenerated_heading_123"></a>3.2.4.2.1.1. If (valid = true)

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i3_result_oneOf_i0_then_problems"></a>3.2.4.2.1.1.1. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 3 > result > oneOf > item 0 > then > problems</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

</blockquote>
</details>

###### <a id="autogenerated_heading_124"></a>3.2.4.2.1.2. Else (i.e.  valid != true)

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i3_result_oneOf_i0_else_problems"></a>3.2.4.2.1.2.1. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 3 > result > oneOf > item 0 > else > problems</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i3_result_oneOf_i0_valid"></a>3.2.4.2.1.3. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 3 > result > oneOf > item 0 > valid</strong>  

</summary>
<blockquote>

|              |           |
| ------------ | --------- |
| **Type**     | `boolean` |
| **Required** | Yes       |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i3_result_oneOf_i0_problems"></a>3.2.4.2.1.4. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 3 > result > oneOf > item 0 > problems</strong>  

</summary>
<blockquote>

|              |                   |
| ------------ | ----------------- |
| **Type**     | `array of object` |
| **Required** | Yes               |

|                      | Array restrictions |
| -------------------- | ------------------ |
| **Min items**        | N/A                |
| **Max items**        | N/A                |
| **Items unicity**    | False              |
| **Additional items** | False              |
| **Tuple validation** | See below          |

| Each item of this array must be                                              | Description |
| ---------------------------------------------------------------------------- | ----------- |
| [problems items](#oneOf_i2_oneOf_i1_oneOf_i3_result_oneOf_i0_problems_items) | -           |

###### <a id="autogenerated_heading_125"></a>3.2.4.2.1.4.1. root > oneOf > item 2 > oneOf > item 1 > oneOf > item 3 > result > oneOf > item 0 > problems > problems items

|                           |             |
| ------------------------- | ----------- |
| **Type**                  | `object`    |
| **Required**              | No          |
| **Additional properties** | Not allowed |

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i3_result_oneOf_i0_problems_items_path"></a>3.2.4.2.1.4.1.1. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 3 > result > oneOf > item 0 > problems > problems items > path</strong>  

</summary>
<blockquote>

|              |                   |
| ------------ | ----------------- |
| **Type**     | `array of string` |
| **Required** | Yes               |

**Description:** Configuration keys leading to the field, without the leaf value property. Use an empty array for global problems.

|                      | Array restrictions |
| -------------------- | ------------------ |
| **Min items**        | N/A                |
| **Max items**        | N/A                |
| **Items unicity**    | False              |
| **Additional items** | False              |
| **Tuple validation** | See below          |

| Each item of this array must be                                                     | Description |
| ----------------------------------------------------------------------------------- | ----------- |
| [path items](#oneOf_i2_oneOf_i1_oneOf_i3_result_oneOf_i0_problems_items_path_items) | -           |

###### <a id="autogenerated_heading_126"></a>3.2.4.2.1.4.1.1.1. root > oneOf > item 2 > oneOf > item 1 > oneOf > item 3 > result > oneOf > item 0 > problems > problems items > path > path items

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i3_result_oneOf_i0_problems_items_message"></a>3.2.4.2.1.4.1.2. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 3 > result > oneOf > item 0 > problems > problems items > message</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | Yes      |

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

</blockquote>
</details>

</blockquote>
<blockquote>

###### <a id="oneOf_i2_oneOf_i1_oneOf_i3_result_oneOf_i1"></a>3.2.4.2.2. Property `root > oneOf > item 2 > oneOf > item 1 > oneOf > item 3 > result > oneOf > registry`

**Title:** registry

|                           |                                                                                                                |
| ------------------------- | -------------------------------------------------------------------------------------------------------------- |
| **Type**                  | `object`                                                                                                       |
| **Required**              | No                                                                                                             |
| **Additional properties** | [Each additional property must conform to the schema](#oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties) |
| **Defined in**            | registry.schema.json                                                                                           |

**Description:** Node definitions a backend offers, keyed by `type`. Keys starting with `__` carry registry metadata.

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend"></a>3.2.4.2.2.1. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend</strong>  

</summary>
<blockquote>

|                           |                                           |
| ------------------------- | ----------------------------------------- |
| **Type**                  | `combining`                               |
| **Required**              | No                                        |
| **Additional properties** | Any type allowed                          |
| **Defined in**            | common.schema.json#/$defs/registryBackend |

**Description:** Header a backend writes under the registry's `__backend` key.

<blockquote>

| All of(Requirement)                                             |
| --------------------------------------------------------------- |
| [item 0](#oneOf_i2_oneOf_i1_oneOf_i0_result___backend_allOf_i0) |
| [item 1](#oneOf_i2_oneOf_i1_oneOf_i0_result___backend_allOf_i1) |
| [item 2](#oneOf_i2_oneOf_i1_oneOf_i0_result___backend_allOf_i2) |

<blockquote>

###### <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_allOf_i0"></a>3.2.4.2.2.1.1. Property `root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > allOf > item 0`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_127"></a>3.2.4.2.2.1.1.1. If (operations = null)

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_allOf_i0_then_operations"></a>3.2.4.2.2.1.1.1.1. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > allOf > item 0 > then > operations</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `combining`      |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

<blockquote>

| All of(Requirement)                                                                      |
| ---------------------------------------------------------------------------------------- |
| [item 0](#oneOf_i2_oneOf_i1_oneOf_i0_result___backend_allOf_i0_then_operations_allOf_i0) |
| [item 1](#oneOf_i2_oneOf_i1_oneOf_i0_result___backend_allOf_i0_then_operations_allOf_i1) |
| [item 2](#oneOf_i2_oneOf_i1_oneOf_i0_result___backend_allOf_i0_then_operations_allOf_i2) |

<blockquote>

###### <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_allOf_i0_then_operations_allOf_i0"></a>3.2.4.2.2.1.1.1.1.1. Property `root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > allOf > item 0 > then > operations > allOf > item 0`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

</blockquote>
<blockquote>

###### <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_allOf_i0_then_operations_allOf_i1"></a>3.2.4.2.2.1.1.1.1.2. Property `root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > allOf > item 0 > then > operations > allOf > item 1`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

</blockquote>
<blockquote>

###### <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_allOf_i0_then_operations_allOf_i2"></a>3.2.4.2.2.1.1.1.1.3. Property `root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > allOf > item 0 > then > operations > allOf > item 2`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

</blockquote>

</blockquote>

</blockquote>
</details>

</blockquote>
<blockquote>

###### <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_allOf_i1"></a>3.2.4.2.2.1.2. Property `root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > allOf > item 1`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_128"></a>3.2.4.2.2.1.2.1. If (operations = null)

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_129"></a>3.2.4.2.2.1.2.1.1. If (operations = null)

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_130"></a>3.2.4.2.2.1.2.1.1.1. The following properties are required
* configuration

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_allOf_i1_then_then_configuration_digest"></a>3.2.4.2.2.1.2.1.1.2. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > allOf > item 1 > then > then > configuration_digest</strong>  

</summary>
<blockquote>

|                        |                                                                                               |
| ---------------------- | --------------------------------------------------------------------------------------------- |
| **Type**               | `string`                                                                                      |
| **Required**           | No                                                                                            |
| **Same definition as** | [digest](#oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_digest) |

**Description:** SHA-256 digest. Protocol v1 hashes the RFC 8785 canonical JSON representation.

</blockquote>
</details>

###### <a id="autogenerated_heading_131"></a>3.2.4.2.2.1.2.1.2. Else (i.e.  operations != null)

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `combining`      |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_132"></a>3.2.4.2.2.1.2.1.2.1. Must **not** be

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `combining`      |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

<blockquote>

| Any of(Option)                                                                         |
| -------------------------------------------------------------------------------------- |
| [item 0](#oneOf_i2_oneOf_i1_oneOf_i0_result___backend_allOf_i1_then_else_not_anyOf_i0) |
| [item 1](#oneOf_i2_oneOf_i1_oneOf_i0_result___backend_allOf_i1_then_else_not_anyOf_i1) |
| [item 2](#oneOf_i2_oneOf_i1_oneOf_i0_result___backend_allOf_i1_then_else_not_anyOf_i2) |

<blockquote>

###### <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_allOf_i1_then_else_not_anyOf_i0"></a>3.2.4.2.2.1.2.1.2.1.1. Property `root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > allOf > item 1 > then > else > not > anyOf > item 0`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_133"></a>3.2.4.2.2.1.2.1.2.1.1.1. The following properties are required
* configuration

</blockquote>
<blockquote>

###### <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_allOf_i1_then_else_not_anyOf_i1"></a>3.2.4.2.2.1.2.1.2.1.2. Property `root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > allOf > item 1 > then > else > not > anyOf > item 1`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_134"></a>3.2.4.2.2.1.2.1.2.1.2.1. The following properties are required
* configuration_file

</blockquote>
<blockquote>

###### <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_allOf_i1_then_else_not_anyOf_i2"></a>3.2.4.2.2.1.2.1.2.1.3. Property `root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > allOf > item 1 > then > else > not > anyOf > item 2`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_135"></a>3.2.4.2.2.1.2.1.2.1.3.1. The following properties are required
* configuration_section_renames

</blockquote>

</blockquote>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_allOf_i1_then_else_configuration_digest"></a>3.2.4.2.2.1.2.1.2.2. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > allOf > item 1 > then > else > configuration_digest</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | No      |

Specific value: `""`

</blockquote>
</details>

###### <a id="autogenerated_heading_136"></a>3.2.4.2.2.1.2.1.3. The following properties are required
* configuration_digest

</blockquote>
<blockquote>

###### <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_allOf_i2"></a>3.2.4.2.2.1.3. Property `root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > allOf > item 2`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_137"></a>3.2.4.2.2.1.3.1. If (operations = null)

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_138"></a>3.2.4.2.2.1.3.1.1. The following properties are required
* configuration_digest
* registry_digest

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_allOf_i2_then_operations"></a>3.2.4.2.2.1.3.1.2. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > allOf > item 2 > then > operations</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `combining`      |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

<blockquote>

| All of(Requirement)                                                                      |
| ---------------------------------------------------------------------------------------- |
| [item 0](#oneOf_i2_oneOf_i1_oneOf_i0_result___backend_allOf_i2_then_operations_allOf_i0) |
| [item 1](#oneOf_i2_oneOf_i1_oneOf_i0_result___backend_allOf_i2_then_operations_allOf_i1) |

<blockquote>

###### <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_allOf_i2_then_operations_allOf_i0"></a>3.2.4.2.2.1.3.1.2.1. Property `root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > allOf > item 2 > then > operations > allOf > item 0`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

</blockquote>
<blockquote>

###### <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_allOf_i2_then_operations_allOf_i1"></a>3.2.4.2.2.1.3.1.2.2. Property `root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > allOf > item 2 > then > operations > allOf > item 1`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

</blockquote>

</blockquote>

</blockquote>
</details>

</blockquote>

</blockquote>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_backend_id"></a>3.2.4.2.2.1.4. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document > backend > id</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | Yes      |

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_backend_plugin"></a>3.2.4.2.2.1.5. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document > backend > plugin</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

| Restrictions                      |                                                                                                                   |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| **Must match regular expression** | ```^[A-Za-z0-9][A-Za-z0-9_.-]*$``` [Test](https://regex101.com/?regex=%5E%5BA-Za-z0-9%5D%5BA-Za-z0-9_.-%5D%2A%24) |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_backend_version"></a>3.2.4.2.2.1.6. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document > backend > version</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

**Description:** Backend implementation version.

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_backend_plugins"></a>3.2.4.2.2.1.7. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document > backend > plugins</strong>  

</summary>
<blockquote>

|              |                   |
| ------------ | ----------------- |
| **Type**     | `array of object` |
| **Required** | No                |

|                      | Array restrictions |
| -------------------- | ------------------ |
| **Min items**        | N/A                |
| **Max items**        | N/A                |
| **Items unicity**    | False              |
| **Additional items** | False              |
| **Tuple validation** | See below          |

| Each item of this array must be                                                                                              | Description |
| ---------------------------------------------------------------------------------------------------------------------------- | ----------- |
| [plugins items](#oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_backend_plugins_items) | -           |

###### <a id="autogenerated_heading_139"></a>3.2.4.2.2.1.7.1. root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document > backend > plugins > plugins items

|                           |             |
| ------------------------- | ----------- |
| **Type**                  | `object`    |
| **Required**              | No          |
| **Additional properties** | Not allowed |

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_backend_plugins_items_id"></a>3.2.4.2.2.1.7.1.1. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document > backend > plugins > plugins items > id</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | Yes      |

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_backend_plugins_items_version"></a>3.2.4.2.2.1.7.1.2. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document > backend > plugins > plugins items > version</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_type_matching"></a>3.2.4.2.2.1.8. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > type_matching</strong>  

</summary>
<blockquote>

|              |                    |
| ------------ | ------------------ |
| **Type**     | `enum (of string)` |
| **Required** | No                 |

**Description:** Type identity rules within this scope. Defaults to exact public IDs.

Must be one of:
* "exact"
* "coral-cpp"
* "coral-python"

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_configuration"></a>3.2.4.2.2.1.9. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > configuration</strong>  

</summary>
<blockquote>

**Title:** parameters

|                           |                                                                                                                      |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| **Type**                  | `object`                                                                                                             |
| **Required**              | No                                                                                                                   |
| **Additional properties** | Any type allowed                                                                                                     |
| **Same definition as**    | [configuration](#oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_configuration) |

**Description:** Editable root parameter tree of the service. Present exactly when `operations` includes `configure`.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_configuration_schema"></a>3.2.4.2.2.1.10. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > configuration_schema</strong>  

</summary>
<blockquote>

|                |                             |
| -------------- | --------------------------- |
| **Type**       | `object or boolean`         |
| **Required**   | No                          |
| **Defined in** | #/$defs/configurationSchema |

**Description:** JSON Schema Draft 2020-12 applied to the full companion configuration parameter tree.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_unavailable_targets"></a>3.2.4.2.2.1.11. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > unavailable_targets</strong>  

</summary>
<blockquote>

|                           |                                                                                                                                              |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| **Type**                  | `object`                                                                                                                                     |
| **Required**              | No                                                                                                                                           |
| **Additional properties** | [Each additional property must conform to the schema](#oneOf_i2_oneOf_i1_oneOf_i0_result___backend_unavailable_targets_additionalProperties) |

**Description:** Configured targets omitted during discovery, keyed by type with an actionable diagnostic.

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_unavailable_targets_additionalProperties"></a>3.2.4.2.2.1.11.1. Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > unavailable_targets > additionalProperties</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_registry_digest"></a>3.2.4.2.2.1.12. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > registry_digest</strong>  

</summary>
<blockquote>

|                        |                                                                                               |
| ---------------------- | --------------------------------------------------------------------------------------------- |
| **Type**               | `string`                                                                                      |
| **Required**           | No                                                                                            |
| **Same definition as** | [digest](#oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_digest) |

**Description:** Identifies the published node definitions, independently of the configuration.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_configuration_digest"></a>3.2.4.2.2.1.13. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > configuration_digest</strong>  

</summary>
<blockquote>

|                           |                                                                |
| ------------------------- | -------------------------------------------------------------- |
| **Type**                  | `combining`                                                    |
| **Required**              | No                                                             |
| **Additional properties** | Any type allowed                                               |
| **Same definition as**    | [configuration_digest](#oneOf_i0_request_configuration_digest) |

**Description:** Digest of `configuration`, or the empty string when the service has no `configure`. Requests carry it unchanged: see [Operations and configuration](../workflow-contract-v1.md#operations-and-configuration).

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_workflow_configuration"></a>3.2.4.2.2.1.14. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > workflow_configuration</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | No      |

Specific value: `true`

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_configuration_file"></a>3.2.4.2.2.1.15. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > configuration_file</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | No      |

**Description:** The service accepts `--configuration CONFIG_FILE` before `exchange`. Only a service with `configure` declares it: see [Launching the backend](../workflow-contract-v1.md#launching-the-backend).

Specific value: `true`

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_operations"></a>3.2.4.2.2.1.16. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > operations</strong>  

</summary>
<blockquote>

|              |                   |
| ------------ | ----------------- |
| **Type**     | `array of string` |
| **Required** | No                |

**Description:** Requests the service accepts. Every service supports discovery. The list may name operations a client does not implement.

|                      | Array restrictions |
| -------------------- | ------------------ |
| **Min items**        | N/A                |
| **Max items**        | N/A                |
| **Items unicity**    | True               |
| **Additional items** | False              |
| **Tuple validation** | See below          |

| Each item of this array must be                                                   | Description |
| --------------------------------------------------------------------------------- | ----------- |
| [operations items](#oneOf_i2_oneOf_i1_oneOf_i0_result___backend_operations_items) | -           |

###### <a id="autogenerated_heading_140"></a>3.2.4.2.2.1.16.1. root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > operations > operations items

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

###### <a id="autogenerated_heading_141"></a>3.2.4.2.2.1.16.2. At least one of the items must be

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | No      |

Specific value: `"configure"`

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_workflow_locations"></a>3.2.4.2.2.1.17. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > workflow_locations</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `array` |
| **Required** | No      |

|                      | Array restrictions |
| -------------------- | ------------------ |
| **Min items**        | N/A                |
| **Max items**        | 64                 |
| **Items unicity**    | False              |
| **Additional items** | False              |
| **Tuple validation** | See below          |

| Each item of this array must be                                                           | Description |
| ----------------------------------------------------------------------------------------- | ----------- |
| [workflowLocation](#oneOf_i2_oneOf_i1_oneOf_i0_result___backend_workflow_locations_items) | -           |

###### <a id="autogenerated_heading_142"></a>3.2.4.2.2.1.17.1. root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > workflow_locations > workflowLocation

|                           |                          |
| ------------------------- | ------------------------ |
| **Type**                  | `object`                 |
| **Required**              | No                       |
| **Additional properties** | Not allowed              |
| **Defined in**            | #/$defs/workflowLocation |

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_workflow_locations_items_id"></a>3.2.4.2.2.1.17.1.1. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > workflow_locations > workflow_locations items > id</strong>  

</summary>
<blockquote>

|                        |                                              |
| ---------------------- | -------------------------------------------- |
| **Type**               | `string`                                     |
| **Required**           | Yes                                          |
| **Same definition as** | [location_id](#oneOf_i0_request_location_id) |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_workflow_locations_items_label"></a>3.2.4.2.2.1.17.1.2. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > workflow_locations > workflow_locations items > label</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | Yes      |

| Restrictions   |     |
| -------------- | --- |
| **Min length** | 1   |
| **Max length** | 120 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_workflow_locations_items_writable"></a>3.2.4.2.2.1.17.1.3. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > workflow_locations > workflow_locations items > writable</strong>  

</summary>
<blockquote>

|              |           |
| ------------ | --------- |
| **Type**     | `boolean` |
| **Required** | Yes       |

</blockquote>
</details>

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_configuration_section_renames"></a>3.2.4.2.2.1.18. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > configuration_section_renames</strong>  

</summary>
<blockquote>

|              |                   |
| ------------ | ----------------- |
| **Type**     | `array of object` |
| **Required** | No                |

|                      | Array restrictions |
| -------------------- | ------------------ |
| **Min items**        | N/A                |
| **Max items**        | 64                 |
| **Items unicity**    | False              |
| **Additional items** | False              |
| **Tuple validation** | See below          |

| Each item of this array must be                                                                                         | Description |
| ----------------------------------------------------------------------------------------------------------------------- | ----------- |
| [configuration_section_renames items](#oneOf_i2_oneOf_i1_oneOf_i0_result___backend_configuration_section_renames_items) | -           |

###### <a id="autogenerated_heading_143"></a>3.2.4.2.2.1.18.1. root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > configuration_section_renames > configuration_section_renames items

|                           |             |
| ------------------------- | ----------- |
| **Type**                  | `object`    |
| **Required**              | No          |
| **Additional properties** | Not allowed |

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_configuration_section_renames_items_path"></a>3.2.4.2.2.1.18.1.1. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > configuration_section_renames > configuration_section_renames items > path</strong>  

</summary>
<blockquote>

|              |                   |
| ------------ | ----------------- |
| **Type**     | `array of string` |
| **Required** | Yes               |

|                      | Array restrictions |
| -------------------- | ------------------ |
| **Min items**        | N/A                |
| **Max items**        | 32                 |
| **Items unicity**    | False              |
| **Additional items** | False              |
| **Tuple validation** | See below          |

| Each item of this array must be                                                                           | Description |
| --------------------------------------------------------------------------------------------------------- | ----------- |
| [path items](#oneOf_i2_oneOf_i1_oneOf_i0_result___backend_configuration_section_renames_items_path_items) | -           |

###### <a id="autogenerated_heading_144"></a>3.2.4.2.2.1.18.1.1.1. root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > configuration_section_renames > configuration_section_renames items > path > path items

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_configuration_section_renames_items_fixed_keys"></a>3.2.4.2.2.1.18.1.2. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > configuration_section_renames > configuration_section_renames items > fixed_keys</strong>  

</summary>
<blockquote>

|              |                   |
| ------------ | ----------------- |
| **Type**     | `array of string` |
| **Required** | No                |

|                      | Array restrictions |
| -------------------- | ------------------ |
| **Min items**        | N/A                |
| **Max items**        | N/A                |
| **Items unicity**    | True               |
| **Additional items** | False              |
| **Tuple validation** | See below          |

| Each item of this array must be                                                                                       | Description |
| --------------------------------------------------------------------------------------------------------------------- | ----------- |
| [fixed_keys items](#oneOf_i2_oneOf_i1_oneOf_i0_result___backend_configuration_section_renames_items_fixed_keys_items) | -           |

###### <a id="autogenerated_heading_145"></a>3.2.4.2.2.1.18.1.2.1. root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > configuration_section_renames > configuration_section_renames items > fixed_keys > fixed_keys items

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_configuration_section_renames_items_references"></a>3.2.4.2.2.1.18.1.3. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > configuration_section_renames > configuration_section_renames items > references</strong>  

</summary>
<blockquote>

|              |                  |
| ------------ | ---------------- |
| **Type**     | `array of array` |
| **Required** | No               |

|                      | Array restrictions |
| -------------------- | ------------------ |
| **Min items**        | N/A                |
| **Max items**        | N/A                |
| **Items unicity**    | False              |
| **Additional items** | False              |
| **Tuple validation** | See below          |

| Each item of this array must be                                                                                       | Description |
| --------------------------------------------------------------------------------------------------------------------- | ----------- |
| [references items](#oneOf_i2_oneOf_i1_oneOf_i0_result___backend_configuration_section_renames_items_references_items) | -           |

###### <a id="autogenerated_heading_146"></a>3.2.4.2.2.1.18.1.3.1. root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > configuration_section_renames > configuration_section_renames items > references > references items

|              |                   |
| ------------ | ----------------- |
| **Type**     | `array of string` |
| **Required** | No                |

|                      | Array restrictions |
| -------------------- | ------------------ |
| **Min items**        | 1                  |
| **Max items**        | 32                 |
| **Items unicity**    | False              |
| **Additional items** | False              |
| **Tuple validation** | See below          |

| Each item of this array must be                                                                                                   | Description |
| --------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| [references items items](#oneOf_i2_oneOf_i1_oneOf_i0_result___backend_configuration_section_renames_items_references_items_items) | -           |

###### <a id="autogenerated_heading_147"></a>3.2.4.2.2.1.18.1.3.1.1. root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > configuration_section_renames > configuration_section_renames items > references > references items > references items items

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_configuration_section_renames_items_key_pattern"></a>3.2.4.2.2.1.18.1.4. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > configuration_section_renames > configuration_section_renames items > key_pattern</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

| Restrictions   |     |
| -------------- | --- |
| **Min length** | 1   |
| **Max length** | 256 |

</blockquote>
</details>

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_features"></a>3.2.4.2.2.1.19. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend > features</strong>  

</summary>
<blockquote>

|                        |                                                                           |
| ---------------------- | ------------------------------------------------------------------------- |
| **Type**               | `array of string`                                                         |
| **Required**           | No                                                                        |
| **Same definition as** | [required_features](#oneOf_i0_request_network_anyOf_i0_required_features) |

**Description:** Supported feature IDs, including optional service capabilities such as configure_validation.

</blockquote>
</details>

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result___backend_name"></a>3.2.4.2.2.2. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > __backend_name</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

**Description:** Backend name CORAL writes when its registry header is switched on.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties"></a>3.2.4.2.2.3. Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > definition</strong>  

</summary>
<blockquote>

|                           |                    |
| ------------------------- | ------------------ |
| **Type**                  | `combining`        |
| **Required**              | No                 |
| **Additional properties** | Not allowed        |
| **Defined in**            | #/$defs/definition |

<blockquote>

| All of(Requirement)                                                        |
| -------------------------------------------------------------------------- |
| [item 0](#oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_allOf_i0) |
| [item 1](#oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_allOf_i1) |
| [item 2](#oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_allOf_i2) |
| [item 3](#oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_allOf_i3) |
| [item 4](#oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_allOf_i4) |
| [item 5](#oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_allOf_i5) |
| [item 6](#oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_allOf_i6) |

<blockquote>

###### <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_allOf_i0"></a>3.2.4.2.2.3.1. Property `root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > allOf > item 0`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_148"></a>3.2.4.2.2.3.1.1. If (selection_source = null)

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_allOf_i0_then_value"></a>3.2.4.2.2.3.1.1.1. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > allOf > item 0 > then > value</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | Yes      |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_allOf_i0_then_inputs"></a>3.2.4.2.2.3.1.1.2. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > allOf > item 0 > then > inputs</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_allOf_i0_then_outputs"></a>3.2.4.2.2.3.1.1.3. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > allOf > item 0 > then > outputs</strong>  

</summary>
<blockquote>

|                           |                                                                                                                                                           |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Type**                  | `object`                                                                                                                                                  |
| **Required**              | No                                                                                                                                                        |
| **Additional properties** | [Each additional property must conform to the schema](#oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_allOf_i0_then_outputs_additionalProperties) |

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_allOf_i0_then_outputs_additionalProperties"></a>3.2.4.2.2.3.1.1.3.1. Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > allOf > item 0 > then > outputs > additionalProperties</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_allOf_i0_then_outputs_additionalProperties_type"></a>3.2.4.2.2.3.1.1.3.1.1. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > allOf > item 0 > then > outputs > additionalProperties > type</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | No      |

Specific value: `"selection"`

</blockquote>
</details>

</blockquote>
</details>

</blockquote>
</details>

</blockquote>
<blockquote>

###### <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_allOf_i1"></a>3.2.4.2.2.3.2. Property `root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > allOf > item 1`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_149"></a>3.2.4.2.2.3.2.1. If (configuration_exposable = true)

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_150"></a>3.2.4.2.2.3.2.1.1. The following properties are required
* configuration

</blockquote>
<blockquote>

###### <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_allOf_i2"></a>3.2.4.2.2.3.3. Property `root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > allOf > item 2`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_151"></a>3.2.4.2.2.3.3.1. If (workflow_inputs = true)

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_allOf_i2_then_node_type"></a>3.2.4.2.2.3.3.1.1. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > allOf > item 2 > then > node_type</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | Yes     |

Specific value: `"network"`

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_allOf_i2_then_value"></a>3.2.4.2.2.3.3.1.2. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > allOf > item 2 > then > value</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | Yes              |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_152"></a>3.2.4.2.2.3.3.1.2.1. The following properties are required
* registry

</blockquote>
</details>

</blockquote>
<blockquote>

###### <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_allOf_i3"></a>3.2.4.2.2.3.4. Property `root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > allOf > item 3`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_153"></a>3.2.4.2.2.3.4.1. If (node_type = "network")

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_allOf_i3_then_value"></a>3.2.4.2.2.3.4.1.1. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > allOf > item 3 > then > value</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `combining`      |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

<blockquote>

| Any of(Option)                                                                                 |
| ---------------------------------------------------------------------------------------------- |
| [item 0](#oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_allOf_i3_then_value_anyOf_i0) |
| [item 1](#oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_allOf_i3_then_value_anyOf_i1) |

<blockquote>

###### <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_allOf_i3_then_value_anyOf_i0"></a>3.2.4.2.2.3.4.1.1.1. Property `root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > allOf > item 3 > then > value > anyOf > item 0`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

</blockquote>
<blockquote>

###### <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_allOf_i3_then_value_anyOf_i1"></a>3.2.4.2.2.3.4.1.1.2. Property `root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > allOf > item 3 > then > value > anyOf > item 1`

|                           |             |
| ------------------------- | ----------- |
| **Type**                  | `object`    |
| **Required**              | No          |
| **Additional properties** | Not allowed |

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_allOf_i3_then_value_anyOf_i1_registry"></a>3.2.4.2.2.3.4.1.1.2.1. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > allOf > item 3 > then > value > anyOf > item 1 > registry</strong>  

</summary>
<blockquote>

**Title:** registry

|                           |                                                                                                                |
| ------------------------- | -------------------------------------------------------------------------------------------------------------- |
| **Type**                  | `object`                                                                                                       |
| **Required**              | Yes                                                                                                            |
| **Additional properties** | [Each additional property must conform to the schema](#oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties) |
| **Same definition as**    | [result](#oneOf_i2_oneOf_i1_oneOf_i0_result)                                                                   |

**Description:** Node definitions a backend offers, keyed by `type`. Keys starting with `__` carry registry metadata.

</blockquote>
</details>

</blockquote>

</blockquote>

</blockquote>
</details>

###### <a id="autogenerated_heading_154"></a>3.2.4.2.2.3.4.2. Else (i.e.  node_type != "network")

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_allOf_i3_else_value"></a>3.2.4.2.2.3.4.2.1. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > allOf > item 3 > else > value</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

</blockquote>
</details>

</blockquote>
<blockquote>

###### <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_allOf_i4"></a>3.2.4.2.2.3.5. Property `root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > allOf > item 4`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_155"></a>3.2.4.2.2.3.5.1. If (configuration_preview = null)

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_156"></a>3.2.4.2.2.3.5.1.1. The following properties are required
* configuration

</blockquote>
<blockquote>

###### <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_allOf_i5"></a>3.2.4.2.2.3.6. Property `root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > allOf > item 5`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_157"></a>3.2.4.2.2.3.6.1. If (path_source = null)

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_158"></a>3.2.4.2.2.3.6.1.1. The following properties are required
* configuration

</blockquote>
<blockquote>

###### <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_allOf_i6"></a>3.2.4.2.2.3.7. Property `root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > allOf > item 6`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_159"></a>3.2.4.2.2.3.7.1. If (supports_run_when = true)

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_160"></a>3.2.4.2.2.3.7.1.1. The following properties are required
* configuration

</blockquote>

</blockquote>###### <a id="autogenerated_heading_161"></a>3.2.4.2.2.3.8. Must **not** be

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_162"></a>3.2.4.2.2.3.8.1. The following properties are required
* arguments

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_type"></a>3.2.4.2.2.3.9. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > type</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | Yes      |

**Description:** Stable case-sensitive type ID within the owning scope.

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_extensions"></a>3.2.4.2.2.3.10. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > extensions</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

**Description:** Optional backend-specific metadata keyed by namespace.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_node_type"></a>3.2.4.2.2.3.11. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > node_type</strong>  

</summary>
<blockquote>

|                        |                                                                                               |
| ---------------------- | --------------------------------------------------------------------------------------------- |
| **Type**               | `enum (of string)`                                                                            |
| **Required**           | No                                                                                            |
| **Same definition as** | [node_type](#oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_node_type) |

**Description:** Rendering hint for a node. Backends identify a node by its `type`, never by `node_type`.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_inputs"></a>3.2.4.2.2.3.12. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > inputs</strong>  

</summary>
<blockquote>

|                           |                                                                                                                                            |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| **Type**                  | `object`                                                                                                                                   |
| **Required**              | Yes                                                                                                                                        |
| **Additional properties** | [Each additional property must conform to the schema](#oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_inputs_additionalProperties) |
| **Defined in**            | #/$defs/ports                                                                                                                              |

**Description:** Input ports declared by this type.

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_inputs_additionalProperties"></a>3.2.4.2.2.3.12.1. Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > inputs > publicPort</strong>  

</summary>
<blockquote>

|                           |                                                                                                                                                                                                                                           |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Type**                  | `object`                                                                                                                                                                                                                                  |
| **Required**              | No                                                                                                                                                                                                                                        |
| **Additional properties** | Not allowed                                                                                                                                                                                                                               |
| **Same definition as**    | [oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_inputs_additionalProperties](#oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_inputs_additionalProperties) |

</blockquote>
</details>

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_outputs"></a>3.2.4.2.2.3.13. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > outputs</strong>  

</summary>
<blockquote>

|                           |                                                                                                                                            |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| **Type**                  | `object`                                                                                                                                   |
| **Required**              | Yes                                                                                                                                        |
| **Additional properties** | [Each additional property must conform to the schema](#oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_inputs_additionalProperties) |
| **Same definition as**    | [inputs](#oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_inputs)                                                                   |

**Description:** Output ports declared by this type.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_selection_source"></a>3.2.4.2.2.3.14. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > selection_source</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | No      |

**Description:** A selection literal. Its instance owns choices and value.

Specific value: `true`

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_name"></a>3.2.4.2.2.3.15. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > name</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_value"></a>3.2.4.2.2.3.16. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > value</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

**Description:** Default literal or embedded registry of a backend node.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_display_name"></a>3.2.4.2.2.3.17. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > display_name</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_palette_section"></a>3.2.4.2.2.3.18. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > palette_section</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

**Description:** Optional visual section in the node palette, independent of the node's class or overload family.

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_palette_subsection"></a>3.2.4.2.2.3.19. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > palette_subsection</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

**Description:** Optional group within the node's palette section or class, such as the name of its execution host.

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_variant_name"></a>3.2.4.2.2.3.20. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > variant_name</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_overload_group"></a>3.2.4.2.2.3.21. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > overload_group</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_operation"></a>3.2.4.2.2.3.22. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > operation</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_class_name"></a>3.2.4.2.2.3.23. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > class_name</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_method_name"></a>3.2.4.2.2.3.24. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > method_name</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_scalar"></a>3.2.4.2.2.3.25. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > scalar</strong>  

</summary>
<blockquote>

|              |                    |
| ------------ | ------------------ |
| **Type**     | `enum (of string)` |
| **Required** | No                 |

**Description:** Editable scalar representation. The wire type is the port type ID.

Must be one of:
* "string"
* "integer"
* "number"
* "boolean"

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_output_type"></a>3.2.4.2.2.3.26. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > output_type</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_description"></a>3.2.4.2.2.3.27. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > description</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_base"></a>3.2.4.2.2.3.28. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > base</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

**Description:** Single base type written by older CORAL releases.

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_bases"></a>3.2.4.2.2.3.29. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > bases</strong>  

</summary>
<blockquote>

|                        |                                                                                                                                 |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| **Type**               | `array of string`                                                                                                               |
| **Required**           | No                                                                                                                              |
| **Same definition as** | [replace](#oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_dynamic_ports_inputs_replace) |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_derived"></a>3.2.4.2.2.3.30. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > derived</strong>  

</summary>
<blockquote>

|                        |                                                                                                                                 |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| **Type**               | `array of string`                                                                                                               |
| **Required**           | No                                                                                                                              |
| **Same definition as** | [replace](#oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_dynamic_ports_inputs_replace) |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_configuration"></a>3.2.4.2.2.3.31. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > configuration</strong>  

</summary>
<blockquote>

**Title:** parameters

|                           |                                                                                                                      |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| **Type**                  | `object`                                                                                                             |
| **Required**              | No                                                                                                                   |
| **Additional properties** | Any type allowed                                                                                                     |
| **Same definition as**    | [configuration](#oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_configuration) |

**Description:** Editor template for instance settings. A canonical workflow saves explicit values and exposures separately.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_configuration_schema"></a>3.2.4.2.2.3.32. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > configuration_schema</strong>  

</summary>
<blockquote>

|                        |                                                                                           |
| ---------------------- | ----------------------------------------------------------------------------------------- |
| **Type**               | `object or boolean`                                                                       |
| **Required**           | No                                                                                        |
| **Same definition as** | [configuration_schema](#oneOf_i2_oneOf_i1_oneOf_i0_result___backend_configuration_schema) |

**Description:** JSON Schema Draft 2020-12 applied to the full companion configuration parameter tree.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_parameter_resource"></a>3.2.4.2.2.3.33. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > parameter_resource</strong>  

</summary>
<blockquote>

|                           |                                             |
| ------------------------- | ------------------------------------------- |
| **Type**                  | `object`                                    |
| **Required**              | No                                          |
| **Additional properties** | Not allowed                                 |
| **Defined in**            | common.schema.json#/$defs/parameterResource |

**Description:** Backend-owned resource that may be edited independently of the workflow instance.

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_parameter_resource_target_type"></a>3.2.4.2.2.3.33.1. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > parameter_resource > target_type</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | Yes      |

**Description:** Type that owns the resource. It can differ from the visible node type.

| Restrictions   |     |
| -------------- | --- |
| **Min length** | 1   |
| **Max length** | 256 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_parameter_resource_resource_id"></a>3.2.4.2.2.3.33.2. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > parameter_resource > resource_id</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | Yes      |

**Description:** Opaque resource identifier supplied to read and write operations.

| Restrictions   |      |
| -------------- | ---- |
| **Min length** | 1    |
| **Max length** | 1024 |

</blockquote>
</details>

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_dynamic_ports"></a>3.2.4.2.2.3.34. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > dynamic_ports</strong>  

</summary>
<blockquote>

|                           |                                                                                                                        |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| **Type**                  | `object`                                                                                                               |
| **Required**              | No                                                                                                                     |
| **Additional properties** | Not allowed                                                                                                            |
| **Same definition as**    | [dynamic_ports](#oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_dynamic_ports) |

**Description:** Per-instance port families offered by this node. An omitted direction cannot be edited.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_supports_run_when"></a>3.2.4.2.2.3.35. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > supports_run_when</strong>  

</summary>
<blockquote>

|              |           |
| ------------ | --------- |
| **Type**     | `boolean` |
| **Required** | No        |

**Description:** Offers a configuration-based execution condition in the stage editor. Defaults to false.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_configuration_exposable"></a>3.2.4.2.2.3.36. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > configuration_exposable</strong>  

</summary>
<blockquote>

|              |           |
| ------------ | --------- |
| **Type**     | `boolean` |
| **Required** | No        |

**Description:** Configuration fields may be exposed as ports. Defaults to false.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_file_outputs"></a>3.2.4.2.2.3.37. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > file_outputs</strong>  

</summary>
<blockquote>

|                        |                                                                                                                    |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------ |
| **Type**               | `array`                                                                                                            |
| **Required**           | No                                                                                                                 |
| **Same definition as** | [file_inputs](#oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_file_inputs) |

**Description:** Ordered file roles. port_id identifies the endpoint independently of position.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_file_inputs"></a>3.2.4.2.2.3.38. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > file_inputs</strong>  

</summary>
<blockquote>

|                        |                                                                                                                    |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------ |
| **Type**               | `array`                                                                                                            |
| **Required**           | No                                                                                                                 |
| **Same definition as** | [file_inputs](#oneOf_i0_request_network_anyOf_i0_registries_additionalProperties_additionalProperties_file_inputs) |

**Description:** Ordered file roles. port_id identifies the endpoint independently of position.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_file_references"></a>3.2.4.2.2.3.39. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > file_references</strong>  

</summary>
<blockquote>

|                           |                                          |
| ------------------------- | ---------------------------------------- |
| **Type**                  | `object`                                 |
| **Required**              | No                                       |
| **Additional properties** | Not allowed                              |
| **Defined in**            | common.schema.json#/$defs/fileReferences |

**Description:** On delegated workflows, templates for inserting a connected File into a child string. Each template surrounds one {id} with literal delimiters.

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_file_references_file_type"></a>3.2.4.2.2.3.39.1. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > file_references > file_type</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | Yes      |

**Description:** Wire type of the ports participating in file reference resolution.

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_file_references_input_directory"></a>3.2.4.2.2.3.39.2. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > file_references > input_directory</strong>  

</summary>
<blockquote>

|                |                               |
| -------------- | ----------------------------- |
| **Type**       | `string`                      |
| **Required**   | No                            |
| **Defined in** | #/$defs/fileReferenceTemplate |

| Restrictions                      |                                                                                                                                                                                             |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Must match regular expression** | ```^(?:(?!\{id\}).)+\{id\}(?:(?!\{id\}).)+$``` [Test](https://regex101.com/?regex=%5E%28%3F%3A%28%3F%21%5C%7Bid%5C%7D%29.%29%2B%5C%7Bid%5C%7D%28%3F%3A%28%3F%21%5C%7Bid%5C%7D%29.%29%2B%24) |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_file_references_inputs"></a>3.2.4.2.2.3.39.3. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > file_references > inputs</strong>  

</summary>
<blockquote>

|                        |                                                                                                            |
| ---------------------- | ---------------------------------------------------------------------------------------------------------- |
| **Type**               | `string`                                                                                                   |
| **Required**           | Yes                                                                                                        |
| **Same definition as** | [input_directory](#oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_file_references_input_directory) |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_file_references_outputs"></a>3.2.4.2.2.3.39.4. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > file_references > outputs</strong>  

</summary>
<blockquote>

|                        |                                                                                                            |
| ---------------------- | ---------------------------------------------------------------------------------------------------------- |
| **Type**               | `string`                                                                                                   |
| **Required**           | Yes                                                                                                        |
| **Same definition as** | [input_directory](#oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_file_references_input_directory) |

</blockquote>
</details>

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_workflow_inputs"></a>3.2.4.2.2.3.40. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > workflow_inputs</strong>  

</summary>
<blockquote>

|              |           |
| ------------ | --------- |
| **Type**     | `boolean` |
| **Required** | No        |

**Description:** Forwards inputs from the embedded workflow. Defaults to false.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_hidden"></a>3.2.4.2.2.3.41. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > hidden</strong>  

</summary>
<blockquote>

|              |           |
| ------------ | --------- |
| **Type**     | `boolean` |
| **Required** | No        |

**Description:** Hide the type from the creation palette while keeping it available for existing graphs.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_configuration_preview"></a>3.2.4.2.2.3.42. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > configuration_preview</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | No      |

**Description:** Offer inherited configuration fields and a display message through resolve_files.

Specific value: `true`

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_path_source"></a>3.2.4.2.2.3.43. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > path_source</strong>  

</summary>
<blockquote>

|                           |                                      |
| ------------------------- | ------------------------------------ |
| **Type**                  | `object`                             |
| **Required**              | No                                   |
| **Additional properties** | Not allowed                          |
| **Defined in**            | common.schema.json#/$defs/pathSource |

**Description:** Preset for offering a node as a path source in the connection menu.

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_path_source_path"></a>3.2.4.2.2.3.43.1. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > path_source > path</strong>  

</summary>
<blockquote>

|              |                   |
| ------------ | ----------------- |
| **Type**     | `array of string` |
| **Required** | Yes               |

**Description:** Configuration path of the exposed string output.

|                      | Array restrictions |
| -------------------- | ------------------ |
| **Min items**        | 1                  |
| **Max items**        | N/A                |
| **Items unicity**    | False              |
| **Additional items** | False              |
| **Tuple validation** | See below          |

| Each item of this array must be                                                              | Description |
| -------------------------------------------------------------------------------------------- | ----------- |
| [path items](#oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_path_source_path_items) | -           |

###### <a id="autogenerated_heading_163"></a>3.2.4.2.2.3.43.1.1. root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > path_source > path > path items

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties_path_source_configuration"></a>3.2.4.2.2.3.43.2. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 0 > result > additionalProperties > path_source > configuration</strong>  

</summary>
<blockquote>

**Title:** parameters

|                           |                                                                                                                      |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| **Type**                  | `object`                                                                                                             |
| **Required**              | No                                                                                                                   |
| **Additional properties** | Any type allowed                                                                                                     |
| **Same definition as**    | [configuration](#oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_configuration) |

**Description:** Optional fields applied over the node configuration when placed from the path menu.

</blockquote>
</details>

</blockquote>
</details>

</blockquote>
</details>

</blockquote>

</blockquote>

</blockquote>
</details>

</blockquote>
<blockquote>

#### <a id="oneOf_i2_oneOf_i1_oneOf_i4"></a>3.2.5. Property `root > oneOf > item 2 > oneOf > item 1 > oneOf > item 4`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i4_operation"></a>3.2.5.1. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 4 > operation</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | No      |

Specific value: `"validate"`

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i4_result"></a>3.2.5.2. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 4 > result</strong>  

</summary>
<blockquote>

|                           |                    |
| ------------------------- | ------------------ |
| **Type**                  | `object`           |
| **Required**              | No                 |
| **Additional properties** | Not allowed        |
| **Defined in**            | #/$defs/validation |

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i4_result_valid"></a>3.2.5.2.1. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 4 > result > valid</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | Yes     |

Specific value: `true`

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i4_result_nodes"></a>3.2.5.2.2. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 4 > result > nodes</strong>  

</summary>
<blockquote>

|                           |                                                                                                                      |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| **Type**                  | `object`                                                                                                             |
| **Required**              | No                                                                                                                   |
| **Additional properties** | [Each additional property must conform to the schema](#oneOf_i2_oneOf_i1_oneOf_i4_result_nodes_additionalProperties) |

**Description:** Preflight states keyed by qualified node ID. Reports only evaluated values, verified files, and execution that can be skipped. The backend rechecks these observations when it runs.

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i4_result_nodes_additionalProperties"></a>3.2.5.2.2.1. Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 4 > result > nodes > node_state</strong>  

</summary>
<blockquote>

|                           |                    |
| ------------------------- | ------------------ |
| **Type**                  | `object`           |
| **Required**              | No                 |
| **Additional properties** | Not allowed        |
| **Defined in**            | #/$defs/node_state |

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i4_result_nodes_additionalProperties_qualified_id"></a>3.2.5.2.2.1.1. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 4 > result > nodes > additionalProperties > qualified_id</strong>  

</summary>
<blockquote>

|                        |                                                                                                     |
| ---------------------- | --------------------------------------------------------------------------------------------------- |
| **Type**               | `string`                                                                                            |
| **Required**           | Yes                                                                                                 |
| **Same definition as** | [qualified_id](#oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_qualified_id) |

**Description:** Backend-local node identifier. Canonical clients use node_path for identity and never split this string.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i4_result_nodes_additionalProperties_state"></a>3.2.5.2.2.1.2. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 4 > result > nodes > additionalProperties > state</strong>  

</summary>
<blockquote>

|              |             |
| ------------ | ----------- |
| **Type**     | `combining` |
| **Required** | Yes         |

<blockquote>

| Any of(Option)                                                                         |
| -------------------------------------------------------------------------------------- |
| [phase](#oneOf_i2_oneOf_i1_oneOf_i4_result_nodes_additionalProperties_state_anyOf_i0)  |
| [item 1](#oneOf_i2_oneOf_i1_oneOf_i4_result_nodes_additionalProperties_state_anyOf_i1) |

<blockquote>

###### <a id="oneOf_i2_oneOf_i1_oneOf_i4_result_nodes_additionalProperties_state_anyOf_i0"></a>3.2.5.2.2.1.2.1. Property `root > oneOf > item 2 > oneOf > item 1 > oneOf > item 4 > result > nodes > additionalProperties > state > anyOf > phase`

|                |                    |
| -------------- | ------------------ |
| **Type**       | `enum (of string)` |
| **Required**   | No                 |
| **Defined in** | #/$defs/phase      |

Must be one of:
* "queued"
* "running"
* "succeeded"
* "failed"
* "cancelled"

</blockquote>
<blockquote>

###### <a id="oneOf_i2_oneOf_i1_oneOf_i4_result_nodes_additionalProperties_state_anyOf_i1"></a>3.2.5.2.2.1.2.2. Property `root > oneOf > item 2 > oneOf > item 1 > oneOf > item 4 > result > nodes > additionalProperties > state > anyOf > item 1`

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | No      |

Specific value: `"skipped"`

</blockquote>

</blockquote>
Must be one of:
* "succeeded"
* "skipped"

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i4_result_nodes_additionalProperties_error"></a>3.2.5.2.2.1.3. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 4 > result > nodes > additionalProperties > error</strong>  

</summary>
<blockquote>

|                           |                          |
| ------------------------- | ------------------------ |
| **Type**                  | `object`                 |
| **Required**              | No                       |
| **Additional properties** | Not allowed              |
| **Same definition as**    | [error](#oneOf_i2_error) |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i4_result_nodes_additionalProperties_outcome"></a>3.2.5.2.2.1.4. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 4 > result > nodes > additionalProperties > outcome</strong>  

</summary>
<blockquote>

|              |                    |
| ------------ | ------------------ |
| **Type**     | `enum (of string)` |
| **Required** | No                 |

Must be one of:
* "condition_false"
* "dependency_skipped"
* "excluded"
* "blocked"
* "not_produced"

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i4_result_nodes_additionalProperties_reused"></a>3.2.5.2.2.1.5. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 4 > result > nodes > additionalProperties > reused</strong>  

</summary>
<blockquote>

|              |           |
| ------------ | --------- |
| **Type**     | `boolean` |
| **Required** | No        |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i4_result_nodes_additionalProperties_waiting_for"></a>3.2.5.2.2.1.6. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 4 > result > nodes > additionalProperties > waiting_for</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i4_result_nodes_additionalProperties_input_value"></a>3.2.5.2.2.1.7. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 4 > result > nodes > additionalProperties > input_value</strong>  

</summary>
<blockquote>

|              |                             |
| ------------ | --------------------------- |
| **Type**     | `boolean, number or string` |
| **Required** | No                          |

**Description:** The resolved input of a primitive, including a connected value when available.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i4_result_nodes_additionalProperties_output_value"></a>3.2.5.2.2.1.8. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 4 > result > nodes > additionalProperties > output_value</strong>  

</summary>
<blockquote>

|              |                             |
| ------------ | --------------------------- |
| **Type**     | `boolean, number or string` |
| **Required** | No                          |

**Description:** The typed result of a primitive's output expression.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i4_result_nodes_additionalProperties_port_values"></a>3.2.5.2.2.1.9. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 4 > result > nodes > additionalProperties > port_values</strong>  

</summary>
<blockquote>

|                           |                                                                                                                                                       |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Type**                  | `object`                                                                                                                                              |
| **Required**              | No                                                                                                                                                    |
| **Additional properties** | [Each additional property must conform to the schema](#oneOf_i2_oneOf_i1_oneOf_i4_result_nodes_additionalProperties_port_values_additionalProperties) |

**Description:** Typed values produced at the declared scalar output ports.

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i4_result_nodes_additionalProperties_port_values_additionalProperties"></a>3.2.5.2.2.1.9.1. Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 4 > result > nodes > additionalProperties > port_values > additionalProperties</strong>  

</summary>
<blockquote>

|              |                             |
| ------------ | --------------------------- |
| **Type**     | `boolean, number or string` |
| **Required** | No                          |

</blockquote>
</details>

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i4_result_nodes_additionalProperties_node_path"></a>3.2.5.2.2.1.10. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 4 > result > nodes > additionalProperties > node_path</strong>  

</summary>
<blockquote>

|                        |                                          |
| ---------------------- | ---------------------------------------- |
| **Type**               | `array of string`                        |
| **Required**           | No                                       |
| **Same definition as** | [node_path](#oneOf_i0_request_node_path) |

</blockquote>
</details>

</blockquote>
</details>

</blockquote>
</details>

</blockquote>
</details>

</blockquote>
<blockquote>

#### <a id="oneOf_i2_oneOf_i1_oneOf_i5"></a>3.2.6. Property `root > oneOf > item 2 > oneOf > item 1 > oneOf > item 5`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i5_operation"></a>3.2.6.1. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 5 > operation</strong>  

</summary>
<blockquote>

|              |                    |
| ------------ | ------------------ |
| **Type**     | `enum (of string)` |
| **Required** | No                 |

Must be one of:
* "submit"
* "status"
* "cancel"
* "pause"
* "resume"
* "replay"

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i5_result"></a>3.2.6.2. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 5 > result</strong>  

</summary>
<blockquote>

|                           |                |
| ------------------------- | -------------- |
| **Type**                  | `object`       |
| **Required**              | No             |
| **Additional properties** | Not allowed    |
| **Defined in**            | #/$defs/status |

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i5_result_run_id"></a>3.2.6.2.1. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 5 > result > run_id</strong>  

</summary>
<blockquote>

|                        |                                    |
| ---------------------- | ---------------------------------- |
| **Type**               | `string`                           |
| **Required**           | Yes                                |
| **Same definition as** | [run_id](#oneOf_i0_request_run_id) |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i5_result_state"></a>3.2.6.2.2. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 5 > result > state</strong>  

</summary>
<blockquote>

|                        |                                                                                                                                                             |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Type**               | `enum (of string)`                                                                                                                                          |
| **Required**           | Yes                                                                                                                                                         |
| **Same definition as** | [oneOf_i2_oneOf_i1_oneOf_i4_result_nodes_additionalProperties_state_anyOf_i0](#oneOf_i2_oneOf_i1_oneOf_i4_result_nodes_additionalProperties_state_anyOf_i0) |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i5_result_revision"></a>3.2.6.2.3. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 5 > result > revision</strong>  

</summary>
<blockquote>

|              |           |
| ------------ | --------- |
| **Type**     | `integer` |
| **Required** | Yes       |

**Description:** Monotonic revision of this run snapshot, including its nodes and scheduling state.

| Restrictions |        |
| ------------ | ------ |
| **Minimum**  | &ge; 0 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i5_result_nodes"></a>3.2.6.2.4. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 5 > result > nodes</strong>  

</summary>
<blockquote>

|                           |                                                                                                                      |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| **Type**                  | `object`                                                                                                             |
| **Required**              | Yes                                                                                                                  |
| **Additional properties** | [Each additional property must conform to the schema](#oneOf_i2_oneOf_i1_oneOf_i5_result_nodes_additionalProperties) |

**Description:** Execution and check states keyed by opaque record keys. Entries may include stages, groups, artifacts and nodes evaluated during preparation.

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i5_result_nodes_additionalProperties"></a>3.2.6.2.4.1. Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 5 > result > nodes > node_state</strong>  

</summary>
<blockquote>

|                           |                                                                                                                               |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| **Type**                  | `object`                                                                                                                      |
| **Required**              | No                                                                                                                            |
| **Additional properties** | Not allowed                                                                                                                   |
| **Same definition as**    | [oneOf_i2_oneOf_i1_oneOf_i4_result_nodes_additionalProperties](#oneOf_i2_oneOf_i1_oneOf_i4_result_nodes_additionalProperties) |

</blockquote>
</details>

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i5_result_error"></a>3.2.6.2.5. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 5 > result > error</strong>  

</summary>
<blockquote>

|                           |                          |
| ------------------------- | ------------------------ |
| **Type**                  | `object`                 |
| **Required**              | No                       |
| **Additional properties** | Not allowed              |
| **Same definition as**    | [error](#oneOf_i2_error) |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i5_result_cancellation_requested"></a>3.2.6.2.6. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 5 > result > cancellation_requested</strong>  

</summary>
<blockquote>

|              |           |
| ------------ | --------- |
| **Type**     | `boolean` |
| **Required** | No        |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i5_result_scheduling"></a>3.2.6.2.7. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 5 > result > scheduling</strong>  

</summary>
<blockquote>

|                           |             |
| ------------------------- | ----------- |
| **Type**                  | `object`    |
| **Required**              | No          |
| **Additional properties** | Not allowed |

**Description:** Run-level admission state. Paused confirms that admitted stages finished or their pending Slurm jobs are held.

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i5_result_scheduling_revision"></a>3.2.6.2.7.1. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 5 > result > scheduling > revision</strong>  

</summary>
<blockquote>

|              |           |
| ------------ | --------- |
| **Type**     | `integer` |
| **Required** | Yes       |

| Restrictions |        |
| ------------ | ------ |
| **Minimum**  | &ge; 0 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i5_result_scheduling_state"></a>3.2.6.2.7.2. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 5 > result > scheduling > state</strong>  

</summary>
<blockquote>

|              |                    |
| ------------ | ------------------ |
| **Type**     | `enum (of string)` |
| **Required** | Yes                |

Must be one of:
* "active"
* "draining"
* "paused"
* "resuming"

</blockquote>
</details>

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i5_result_source_run_id"></a>3.2.6.2.8. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 5 > result > source_run_id</strong>  

</summary>
<blockquote>

|                        |                                    |
| ---------------------- | ---------------------------------- |
| **Type**               | `string`                           |
| **Required**           | No                                 |
| **Same definition as** | [run_id](#oneOf_i0_request_run_id) |

**Description:** Run from which this replay was created.

</blockquote>
</details>

</blockquote>
</details>

</blockquote>
<blockquote>

#### <a id="oneOf_i2_oneOf_i1_oneOf_i6"></a>3.2.7. Property `root > oneOf > item 2 > oneOf > item 1 > oneOf > item 6`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i6_operation"></a>3.2.7.1. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 6 > operation</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | No      |

Specific value: `"logs"`

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i6_result"></a>3.2.7.2. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 6 > result</strong>  

</summary>
<blockquote>

|                           |              |
| ------------------------- | ------------ |
| **Type**                  | `object`     |
| **Required**              | No           |
| **Additional properties** | Not allowed  |
| **Defined in**            | #/$defs/logs |

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i6_result_run_id"></a>3.2.7.2.1. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 6 > result > run_id</strong>  

</summary>
<blockquote>

|                        |                                    |
| ---------------------- | ---------------------------------- |
| **Type**               | `string`                           |
| **Required**           | Yes                                |
| **Same definition as** | [run_id](#oneOf_i0_request_run_id) |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i6_result_logs"></a>3.2.7.2.2. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 6 > result > logs</strong>  

</summary>
<blockquote>

|                           |                                                                                                                     |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| **Type**                  | `object`                                                                                                            |
| **Required**              | Yes                                                                                                                 |
| **Additional properties** | [Each additional property must conform to the schema](#oneOf_i2_oneOf_i1_oneOf_i6_result_logs_additionalProperties) |

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i6_result_logs_additionalProperties"></a>3.2.7.2.2.1. Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 6 > result > logs > additionalProperties</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

</blockquote>
</details>

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i6_result_next_cursor"></a>3.2.7.2.3. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 6 > result > next_cursor</strong>  

</summary>
<blockquote>

|              |                  |
| ------------ | ---------------- |
| **Type**     | `string or null` |
| **Required** | Yes              |

**Description:** Opaque continuation for this run, or null at the end of currently available logs.

| Restrictions   |     |
| -------------- | --- |
| **Min length** | 1   |
| **Max length** | 256 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i6_result_node_paths"></a>3.2.7.2.4. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 6 > result > node_paths</strong>  

</summary>
<blockquote>

|                           |                                                                                                                           |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| **Type**                  | `object`                                                                                                                  |
| **Required**              | No                                                                                                                        |
| **Additional properties** | [Each additional property must conform to the schema](#oneOf_i2_oneOf_i1_oneOf_i6_result_node_paths_additionalProperties) |

**Description:** Maps log record keys to snapshot paths.

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i6_result_node_paths_additionalProperties"></a>3.2.7.2.4.1. Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 6 > result > node_paths > nodePath</strong>  

</summary>
<blockquote>

|                        |                                          |
| ---------------------- | ---------------------------------------- |
| **Type**               | `array of string`                        |
| **Required**           | No                                       |
| **Same definition as** | [node_path](#oneOf_i0_request_node_path) |

</blockquote>
</details>

</blockquote>
</details>

</blockquote>
</details>

</blockquote>
<blockquote>

#### <a id="oneOf_i2_oneOf_i1_oneOf_i7"></a>3.2.8. Property `root > oneOf > item 2 > oneOf > item 1 > oneOf > item 7`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i7_operation"></a>3.2.8.1. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 7 > operation</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | No      |

Specific value: `"outputs"`

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i7_result"></a>3.2.8.2. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 7 > result</strong>  

</summary>
<blockquote>

|                           |                 |
| ------------------------- | --------------- |
| **Type**                  | `object`        |
| **Required**              | No              |
| **Additional properties** | Not allowed     |
| **Defined in**            | #/$defs/outputs |

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i7_result_run_id"></a>3.2.8.2.1. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 7 > result > run_id</strong>  

</summary>
<blockquote>

|                        |                                    |
| ---------------------- | ---------------------------------- |
| **Type**               | `string`                           |
| **Required**           | Yes                                |
| **Same definition as** | [run_id](#oneOf_i0_request_run_id) |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i7_result_outputs"></a>3.2.8.2.2. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 7 > result > outputs</strong>  

</summary>
<blockquote>

|                           |                                                                                                                        |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| **Type**                  | `object`                                                                                                               |
| **Required**              | Yes                                                                                                                    |
| **Additional properties** | [Each additional property must conform to the schema](#oneOf_i2_oneOf_i1_oneOf_i7_result_outputs_additionalProperties) |

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i7_result_outputs_additionalProperties"></a>3.2.8.2.2.1. Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 7 > result > outputs > additionalProperties</strong>  

</summary>
<blockquote>

|              |                   |
| ------------ | ----------------- |
| **Type**     | `array of object` |
| **Required** | No                |

|                      | Array restrictions |
| -------------------- | ------------------ |
| **Min items**        | N/A                |
| **Max items**        | N/A                |
| **Items unicity**    | False              |
| **Additional items** | False              |
| **Tuple validation** | See below          |

| Each item of this array must be                                                                     | Description |
| --------------------------------------------------------------------------------------------------- | ----------- |
| [additionalProperties items](#oneOf_i2_oneOf_i1_oneOf_i7_result_outputs_additionalProperties_items) | -           |

###### <a id="autogenerated_heading_164"></a>3.2.8.2.2.1.1. root > oneOf > item 2 > oneOf > item 1 > oneOf > item 7 > result > outputs > additionalProperties > additionalProperties items

|                           |             |
| ------------------------- | ----------- |
| **Type**                  | `object`    |
| **Required**              | No          |
| **Additional properties** | Not allowed |

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i7_result_outputs_additionalProperties_items_name"></a>3.2.8.2.2.1.1.1. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 7 > result > outputs > additionalProperties > additionalProperties items > name</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | Yes      |

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i7_result_outputs_additionalProperties_items_media_type"></a>3.2.8.2.2.1.1.2. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 7 > result > outputs > additionalProperties > additionalProperties items > media_type</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | Yes      |

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i7_result_outputs_additionalProperties_items_artifact_revision"></a>3.2.8.2.2.1.1.3. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 7 > result > outputs > additionalProperties > additionalProperties items > artifact_revision</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i7_result_outputs_additionalProperties_items_viewer_url"></a>3.2.8.2.2.1.1.4. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 7 > result > outputs > additionalProperties > additionalProperties items > viewer_url</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

| Restrictions                      |                                                                                                                                                                                   |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Must match regular expression** | ```^https?://[^/@?#\s]+(?:[/?#][^\s]*)?$``` [Test](https://regex101.com/?regex=%5Ehttps%3F%3A%2F%2F%5B%5E%2F%40%3F%23%5Cs%5D%2B%28%3F%3A%5B%2F%3F%23%5D%5B%5E%5Cs%5D%2A%29%3F%24) |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i7_result_outputs_additionalProperties_items_view_path"></a>3.2.8.2.2.1.1.5. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 7 > result > outputs > additionalProperties > additionalProperties items > view_path</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

</blockquote>
</details>

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i7_result_node_paths"></a>3.2.8.2.3. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 7 > result > node_paths</strong>  

</summary>
<blockquote>

|                           |                                                                                                                           |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| **Type**                  | `object`                                                                                                                  |
| **Required**              | No                                                                                                                        |
| **Additional properties** | [Each additional property must conform to the schema](#oneOf_i2_oneOf_i1_oneOf_i7_result_node_paths_additionalProperties) |

**Description:** Maps output record keys to snapshot paths.

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i7_result_node_paths_additionalProperties"></a>3.2.8.2.3.1. Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 7 > result > node_paths > nodePath</strong>  

</summary>
<blockquote>

|                        |                                          |
| ---------------------- | ---------------------------------------- |
| **Type**               | `array of string`                        |
| **Required**           | No                                       |
| **Same definition as** | [node_path](#oneOf_i0_request_node_path) |

</blockquote>
</details>

</blockquote>
</details>

</blockquote>
</details>

</blockquote>
<blockquote>

#### <a id="oneOf_i2_oneOf_i1_oneOf_i8"></a>3.2.9. Property `root > oneOf > item 2 > oneOf > item 1 > oneOf > item 8`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i8_operation"></a>3.2.9.1. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 8 > operation</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | No      |

Specific value: `"migrate"`

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i8_result"></a>3.2.9.2. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 8 > result</strong>  

</summary>
<blockquote>

|                           |                 |
| ------------------------- | --------------- |
| **Type**                  | `object`        |
| **Required**              | No              |
| **Additional properties** | Not allowed     |
| **Defined in**            | #/$defs/migrate |

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i8_result_network"></a>3.2.9.2.1. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 8 > result > network</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `combining`      |
| **Required**              | Yes              |
| **Additional properties** | Any type allowed |

<blockquote>

| Any of(Option)                                                           |
| ------------------------------------------------------------------------ |
| [Saved workflow v1](#oneOf_i2_oneOf_i1_oneOf_i8_result_network_anyOf_i0) |
| [network](#oneOf_i2_oneOf_i1_oneOf_i8_result_network_anyOf_i1)           |

<blockquote>

###### <a id="oneOf_i2_oneOf_i1_oneOf_i8_result_network_anyOf_i0"></a>3.2.9.2.1.1. Property `root > oneOf > item 2 > oneOf > item 1 > oneOf > item 8 > result > network > anyOf > Saved workflow v1`

**Title:** Saved workflow v1

|                           |                                                         |
| ------------------------- | ------------------------------------------------------- |
| **Type**                  | `object`                                                |
| **Required**              | No                                                      |
| **Additional properties** | Not allowed                                             |
| **Same definition as**    | [Saved workflow v1](#oneOf_i0_request_network_anyOf_i0) |

**Description:** The canonical saved graph. The backend additionally validates links, scopes, type compatibility and execution semantics.

</blockquote>
<blockquote>

###### <a id="oneOf_i2_oneOf_i1_oneOf_i8_result_network_anyOf_i1"></a>3.2.9.2.1.2. Property `root > oneOf > item 2 > oneOf > item 1 > oneOf > item 8 > result > network > anyOf > network`

**Title:** network

|                           |                                               |
| ------------------------- | --------------------------------------------- |
| **Type**                  | `object`                                      |
| **Required**              | No                                            |
| **Additional properties** | Any type allowed                              |
| **Same definition as**    | [network](#oneOf_i0_request_network_anyOf_i1) |

**Description:** Native network interchange for adapters and imports. Editors save workflow-v1. The native execution form is described by network-execution.schema.json.

</blockquote>

</blockquote>

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i8_result_changes"></a>3.2.9.2.2. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 8 > result > changes</strong>  

</summary>
<blockquote>

|              |                   |
| ------------ | ----------------- |
| **Type**     | `array of string` |
| **Required** | Yes               |

|                      | Array restrictions |
| -------------------- | ------------------ |
| **Min items**        | N/A                |
| **Max items**        | N/A                |
| **Items unicity**    | False              |
| **Additional items** | False              |
| **Tuple validation** | See below          |

| Each item of this array must be                                   | Description |
| ----------------------------------------------------------------- | ----------- |
| [changes items](#oneOf_i2_oneOf_i1_oneOf_i8_result_changes_items) | -           |

###### <a id="autogenerated_heading_165"></a>3.2.9.2.2.1. root > oneOf > item 2 > oneOf > item 1 > oneOf > item 8 > result > changes > changes items

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

</blockquote>
</details>

</blockquote>
</details>

</blockquote>
<blockquote>

#### <a id="oneOf_i2_oneOf_i1_oneOf_i9"></a>3.2.10. Property `root > oneOf > item 2 > oneOf > item 1 > oneOf > item 9`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i9_operation"></a>3.2.10.1. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 9 > operation</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | No      |

Specific value: `"artifact"`

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i9_result"></a>3.2.10.2. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 9 > result</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Not allowed      |
| **Defined in**            | #/$defs/artifact |

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i9_result_name"></a>3.2.10.2.1. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 9 > result > name</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | Yes      |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i9_result_media_type"></a>3.2.10.2.2. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 9 > result > media_type</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | Yes      |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i9_result_data"></a>3.2.10.2.3. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 9 > result > data</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | Yes      |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i9_result_artifact_revision"></a>3.2.10.2.4. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 9 > result > artifact_revision</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | Yes      |

**Description:** Revision of the bytes being read. Pass it on every continuation.

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i9_result_next_offset"></a>3.2.10.2.5. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 9 > result > next_offset</strong>  

</summary>
<blockquote>

|              |                   |
| ------------ | ----------------- |
| **Type**     | `integer or null` |
| **Required** | Yes               |

**Description:** Byte offset for the next chunk, or null at the end.

| Restrictions |        |
| ------------ | ------ |
| **Minimum**  | &ge; 1 |

</blockquote>
</details>

</blockquote>
</details>

</blockquote>
<blockquote>

#### <a id="oneOf_i2_oneOf_i1_oneOf_i10"></a>3.2.11. Property `root > oneOf > item 2 > oneOf > item 1 > oneOf > item 10`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i10_operation"></a>3.2.11.1. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 10 > operation</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | No      |

Specific value: `"list_workflows"`

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i10_result"></a>3.2.11.2. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 10 > result</strong>  

</summary>
<blockquote>

|                           |                        |
| ------------------------- | ---------------------- |
| **Type**                  | `object`               |
| **Required**              | No                     |
| **Additional properties** | Not allowed            |
| **Defined in**            | #/$defs/list_workflows |

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i10_result_entries"></a>3.2.11.2.1. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 10 > result > entries</strong>  

</summary>
<blockquote>

|              |                   |
| ------------ | ----------------- |
| **Type**     | `array of object` |
| **Required** | Yes               |

|                      | Array restrictions |
| -------------------- | ------------------ |
| **Min items**        | N/A                |
| **Max items**        | N/A                |
| **Items unicity**    | False              |
| **Additional items** | False              |
| **Tuple validation** | See below          |

| Each item of this array must be                                    | Description |
| ------------------------------------------------------------------ | ----------- |
| [entries items](#oneOf_i2_oneOf_i1_oneOf_i10_result_entries_items) | -           |

###### <a id="autogenerated_heading_166"></a>3.2.11.2.1.1. root > oneOf > item 2 > oneOf > item 1 > oneOf > item 10 > result > entries > entries items

|                           |             |
| ------------------------- | ----------- |
| **Type**                  | `object`    |
| **Required**              | No          |
| **Additional properties** | Not allowed |

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i10_result_entries_items_name"></a>3.2.11.2.1.1.1. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 10 > result > entries > entries items > name</strong>  

</summary>
<blockquote>

|                        |                                                  |
| ---------------------- | ------------------------------------------------ |
| **Type**               | `string`                                         |
| **Required**           | Yes                                              |
| **Same definition as** | [workflow_name](#oneOf_i0_request_workflow_name) |

**Description:** A JSON file name within a configured workflow location.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i10_result_entries_items_revision"></a>3.2.11.2.1.1.2. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 10 > result > entries > entries items > revision</strong>  

</summary>
<blockquote>

|                        |                                                                                                                 |
| ---------------------- | --------------------------------------------------------------------------------------------------------------- |
| **Type**               | `string`                                                                                                        |
| **Required**           | Yes                                                                                                             |
| **Same definition as** | [oneOf_i0_request_oneOf_i14_expected_revision_anyOf_i0](#oneOf_i0_request_oneOf_i14_expected_revision_anyOf_i0) |

**Description:** SHA-256 of the persisted file bytes.

</blockquote>
</details>

</blockquote>
</details>

</blockquote>
</details>

</blockquote>
<blockquote>

#### <a id="oneOf_i2_oneOf_i1_oneOf_i11"></a>3.2.12. Property `root > oneOf > item 2 > oneOf > item 1 > oneOf > item 11`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i11_operation"></a>3.2.12.1. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 11 > operation</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | No      |

Specific value: `"read_workflow"`

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i11_result"></a>3.2.12.2. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 11 > result</strong>  

</summary>
<blockquote>

|                           |                       |
| ------------------------- | --------------------- |
| **Type**                  | `object`              |
| **Required**              | No                    |
| **Additional properties** | Not allowed           |
| **Defined in**            | #/$defs/read_workflow |

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i11_result_name"></a>3.2.12.2.1. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 11 > result > name</strong>  

</summary>
<blockquote>

|                        |                                                  |
| ---------------------- | ------------------------------------------------ |
| **Type**               | `string`                                         |
| **Required**           | Yes                                              |
| **Same definition as** | [workflow_name](#oneOf_i0_request_workflow_name) |

**Description:** A JSON file name within a configured workflow location.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i11_result_revision"></a>3.2.12.2.2. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 11 > result > revision</strong>  

</summary>
<blockquote>

|                        |                                                                                                                 |
| ---------------------- | --------------------------------------------------------------------------------------------------------------- |
| **Type**               | `string`                                                                                                        |
| **Required**           | Yes                                                                                                             |
| **Same definition as** | [oneOf_i0_request_oneOf_i14_expected_revision_anyOf_i0](#oneOf_i0_request_oneOf_i14_expected_revision_anyOf_i0) |

**Description:** SHA-256 of the persisted file bytes.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i11_result_network"></a>3.2.12.2.3. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 11 > result > network</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `combining`      |
| **Required**              | Yes              |
| **Additional properties** | Any type allowed |

<blockquote>

| Any of(Option)                                                            |
| ------------------------------------------------------------------------- |
| [Saved workflow v1](#oneOf_i2_oneOf_i1_oneOf_i11_result_network_anyOf_i0) |
| [network](#oneOf_i2_oneOf_i1_oneOf_i11_result_network_anyOf_i1)           |

<blockquote>

###### <a id="oneOf_i2_oneOf_i1_oneOf_i11_result_network_anyOf_i0"></a>3.2.12.2.3.1. Property `root > oneOf > item 2 > oneOf > item 1 > oneOf > item 11 > result > network > anyOf > Saved workflow v1`

**Title:** Saved workflow v1

|                           |                                                         |
| ------------------------- | ------------------------------------------------------- |
| **Type**                  | `object`                                                |
| **Required**              | No                                                      |
| **Additional properties** | Not allowed                                             |
| **Same definition as**    | [Saved workflow v1](#oneOf_i0_request_network_anyOf_i0) |

**Description:** The canonical saved graph. The backend additionally validates links, scopes, type compatibility and execution semantics.

</blockquote>
<blockquote>

###### <a id="oneOf_i2_oneOf_i1_oneOf_i11_result_network_anyOf_i1"></a>3.2.12.2.3.2. Property `root > oneOf > item 2 > oneOf > item 1 > oneOf > item 11 > result > network > anyOf > network`

**Title:** network

|                           |                                               |
| ------------------------- | --------------------------------------------- |
| **Type**                  | `object`                                      |
| **Required**              | No                                            |
| **Additional properties** | Any type allowed                              |
| **Same definition as**    | [network](#oneOf_i0_request_network_anyOf_i1) |

**Description:** Native network interchange for adapters and imports. Editors save workflow-v1. The native execution form is described by network-execution.schema.json.

</blockquote>

</blockquote>

</blockquote>
</details>

</blockquote>
</details>

</blockquote>
<blockquote>

#### <a id="oneOf_i2_oneOf_i1_oneOf_i12"></a>3.2.13. Property `root > oneOf > item 2 > oneOf > item 1 > oneOf > item 12`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i12_operation"></a>3.2.13.1. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 12 > operation</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | No      |

Specific value: `"write_workflow"`

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i12_result"></a>3.2.13.2. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 12 > result</strong>  

</summary>
<blockquote>

|                           |                        |
| ------------------------- | ---------------------- |
| **Type**                  | `object`               |
| **Required**              | No                     |
| **Additional properties** | Not allowed            |
| **Defined in**            | #/$defs/write_workflow |

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i12_result_name"></a>3.2.13.2.1. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 12 > result > name</strong>  

</summary>
<blockquote>

|                        |                                                  |
| ---------------------- | ------------------------------------------------ |
| **Type**               | `string`                                         |
| **Required**           | Yes                                              |
| **Same definition as** | [workflow_name](#oneOf_i0_request_workflow_name) |

**Description:** A JSON file name within a configured workflow location.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i12_result_revision"></a>3.2.13.2.2. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 12 > result > revision</strong>  

</summary>
<blockquote>

|                        |                                                                                                                 |
| ---------------------- | --------------------------------------------------------------------------------------------------------------- |
| **Type**               | `string`                                                                                                        |
| **Required**           | Yes                                                                                                             |
| **Same definition as** | [oneOf_i0_request_oneOf_i14_expected_revision_anyOf_i0](#oneOf_i0_request_oneOf_i14_expected_revision_anyOf_i0) |

**Description:** SHA-256 of the persisted file bytes.

</blockquote>
</details>

</blockquote>
</details>

</blockquote>
<blockquote>

#### <a id="oneOf_i2_oneOf_i1_oneOf_i13"></a>3.2.14. Property `root > oneOf > item 2 > oneOf > item 1 > oneOf > item 13`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i13_operation"></a>3.2.14.1. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 13 > operation</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | No      |

Specific value: `"resolve_files"`

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i13_result"></a>3.2.14.2. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 13 > result</strong>  

</summary>
<blockquote>

|                           |                       |
| ------------------------- | --------------------- |
| **Type**                  | `object`              |
| **Required**              | No                    |
| **Additional properties** | Not allowed           |
| **Defined in**            | #/$defs/resolvedFiles |

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i13_result_choices"></a>3.2.14.2.1. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 13 > result > choices</strong>  

</summary>
<blockquote>

|              |                   |
| ------------ | ----------------- |
| **Type**     | `array of object` |
| **Required** | No                |

**Description:** Tokens and display labels offered for insertion.

|                      | Array restrictions |
| -------------------- | ------------------ |
| **Min items**        | N/A                |
| **Max items**        | N/A                |
| **Items unicity**    | False              |
| **Additional items** | False              |
| **Tuple validation** | See below          |

| Each item of this array must be                                    | Description |
| ------------------------------------------------------------------ | ----------- |
| [choices items](#oneOf_i2_oneOf_i1_oneOf_i13_result_choices_items) | -           |

###### <a id="autogenerated_heading_167"></a>3.2.14.2.1.1. root > oneOf > item 2 > oneOf > item 1 > oneOf > item 13 > result > choices > choices items

|                           |             |
| ------------------------- | ----------- |
| **Type**                  | `object`    |
| **Required**              | No          |
| **Additional properties** | Not allowed |

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i13_result_choices_items_token"></a>3.2.14.2.1.1.1. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 13 > result > choices > choices items > token</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | Yes      |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i13_result_choices_items_label"></a>3.2.14.2.1.1.2. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 13 > result > choices > choices items > label</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | Yes      |

</blockquote>
</details>

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i13_result_valid"></a>3.2.14.2.2. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 13 > result > valid</strong>  

</summary>
<blockquote>

|              |                   |
| ------------ | ----------------- |
| **Type**     | `array of string` |
| **Required** | No                |

**Description:** Accepted tokens, including aliases.

|                      | Array restrictions |
| -------------------- | ------------------ |
| **Min items**        | N/A                |
| **Max items**        | N/A                |
| **Items unicity**    | True               |
| **Additional items** | False              |
| **Tuple validation** | See below          |

| Each item of this array must be                                | Description |
| -------------------------------------------------------------- | ----------- |
| [valid items](#oneOf_i2_oneOf_i1_oneOf_i13_result_valid_items) | -           |

###### <a id="autogenerated_heading_168"></a>3.2.14.2.2.1. root > oneOf > item 2 > oneOf > item 1 > oneOf > item 13 > result > valid > valid items

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i13_result_message"></a>3.2.14.2.3. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 13 > result > message</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

**Description:** Text displayed in the configuration editor.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i13_result_inherited_configuration"></a>3.2.14.2.4. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 13 > result > inherited_configuration</strong>  

</summary>
<blockquote>

**Title:** parameters

|                           |                                                                                                                      |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| **Type**                  | `object`                                                                                                             |
| **Required**              | No                                                                                                                   |
| **Additional properties** | Any type allowed                                                                                                     |
| **Same definition as**    | [configuration](#oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_configuration) |

**Description:** Values inherited from connected resources. Explicit configuration fields take precedence.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i13_result_configuration_schema"></a>3.2.14.2.5. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 13 > result > configuration_schema</strong>  

</summary>
<blockquote>

|                        |                                                                                           |
| ---------------------- | ----------------------------------------------------------------------------------------- |
| **Type**               | `object or boolean`                                                                       |
| **Required**           | No                                                                                        |
| **Same definition as** | [configuration_schema](#oneOf_i2_oneOf_i1_oneOf_i0_result___backend_configuration_schema) |

**Description:** Optional connection-specific schema applied to the effective configuration after merging inherited fields and instance overrides. Also apply the registry schema when declared.

</blockquote>
</details>

</blockquote>
</details>

</blockquote>
<blockquote>

#### <a id="oneOf_i2_oneOf_i1_oneOf_i14"></a>3.2.15. Property `root > oneOf > item 2 > oneOf > item 1 > oneOf > item 14`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i14_operation"></a>3.2.15.1. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 14 > operation</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | No      |

Specific value: `"read_parameters"`

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i14_result"></a>3.2.15.2. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 14 > result</strong>  

</summary>
<blockquote>

|                           |                         |
| ------------------------- | ----------------------- |
| **Type**                  | `object`                |
| **Required**              | No                      |
| **Additional properties** | Not allowed             |
| **Defined in**            | #/$defs/read_parameters |

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i14_result_parameters"></a>3.2.15.2.1. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 14 > result > parameters</strong>  

</summary>
<blockquote>

**Title:** parameters

|                           |                                                                                                                      |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| **Type**                  | `object`                                                                                                             |
| **Required**              | Yes                                                                                                                  |
| **Additional properties** | Any type allowed                                                                                                     |
| **Same definition as**    | [configuration](#oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_configuration) |

**Description:** Editable tree with the same field descriptors used for discovery.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i14_result_revision"></a>3.2.15.2.2. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 14 > result > revision</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | Yes      |

**Description:** Opaque resource revision for the next edit.

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

</blockquote>
</details>

</blockquote>
<blockquote>

#### <a id="oneOf_i2_oneOf_i1_oneOf_i15"></a>3.2.16. Property `root > oneOf > item 2 > oneOf > item 1 > oneOf > item 15`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i15_operation"></a>3.2.16.1. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 15 > operation</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | No      |

Specific value: `"write_parameters"`

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i15_result"></a>3.2.16.2. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 15 > result</strong>  

</summary>
<blockquote>

|                           |                          |
| ------------------------- | ------------------------ |
| **Type**                  | `object`                 |
| **Required**              | No                       |
| **Additional properties** | Not allowed              |
| **Defined in**            | #/$defs/write_parameters |

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i15_result_revision"></a>3.2.16.2.1. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 15 > result > revision</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | Yes      |

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

</blockquote>
</details>

</blockquote>
<blockquote>

#### <a id="oneOf_i2_oneOf_i1_oneOf_i16"></a>3.2.17. Property `root > oneOf > item 2 > oneOf > item 1 > oneOf > item 16`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i16_operation"></a>3.2.17.1. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 16 > operation</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | No      |

Specific value: `"import_workflow_source"`

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i16_result"></a>3.2.17.2. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 16 > result</strong>  

</summary>
<blockquote>

|                           |             |
| ------------------------- | ----------- |
| **Type**                  | `object`    |
| **Required**              | No          |
| **Additional properties** | Not allowed |

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i16_result_document"></a>3.2.17.2.1. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 16 > result > document</strong>  

</summary>
<blockquote>

**Title:** Saved workflow v1

|                           |                                                         |
| ------------------------- | ------------------------------------------------------- |
| **Type**                  | `object`                                                |
| **Required**              | Yes                                                     |
| **Additional properties** | Not allowed                                             |
| **Same definition as**    | [Saved workflow v1](#oneOf_i0_request_network_anyOf_i0) |

**Description:** The canonical saved graph. The backend additionally validates links, scopes, type compatibility and execution semantics.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i16_result_configuration_digest"></a>3.2.17.2.2. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 16 > result > configuration_digest</strong>  

</summary>
<blockquote>

|                           |                                                                |
| ------------------------- | -------------------------------------------------------------- |
| **Type**                  | `combining`                                                    |
| **Required**              | Yes                                                            |
| **Additional properties** | Any type allowed                                               |
| **Same definition as**    | [configuration_digest](#oneOf_i0_request_configuration_digest) |

**Description:** Configuration revision, or the empty string for a service without configure.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i16_result_registry_digest"></a>3.2.17.2.3. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 16 > result > registry_digest</strong>  

</summary>
<blockquote>

|                        |                                                      |
| ---------------------- | ---------------------------------------------------- |
| **Type**               | `string`                                             |
| **Required**           | No                                                   |
| **Same definition as** | [registry_digest](#oneOf_i0_request_registry_digest) |

**Description:** SHA-256 digest. Protocol v1 hashes the RFC 8785 canonical JSON representation.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i16_result_edits"></a>3.2.17.2.4. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 16 > result > edits</strong>  

</summary>
<blockquote>

|              |                   |
| ------------ | ----------------- |
| **Type**     | `array of object` |
| **Required** | No                |

|                      | Array restrictions |
| -------------------- | ------------------ |
| **Min items**        | N/A                |
| **Max items**        | 100                |
| **Items unicity**    | False              |
| **Additional items** | False              |
| **Tuple validation** | See below          |

| Each item of this array must be                                | Description |
| -------------------------------------------------------------- | ----------- |
| [edits items](#oneOf_i2_oneOf_i1_oneOf_i16_result_edits_items) | -           |

###### <a id="autogenerated_heading_169"></a>3.2.17.2.4.1. root > oneOf > item 2 > oneOf > item 1 > oneOf > item 16 > result > edits > edits items

|                           |             |
| ------------------------- | ----------- |
| **Type**                  | `object`    |
| **Required**              | No          |
| **Additional properties** | Not allowed |

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i16_result_edits_items_action"></a>3.2.17.2.4.1.1. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 16 > result > edits > edits items > action</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | Yes     |

Specific value: `"add"`

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i16_result_edits_items_path"></a>3.2.17.2.4.1.2. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 16 > result > edits > edits items > path</strong>  

</summary>
<blockquote>

|              |                   |
| ------------ | ----------------- |
| **Type**     | `array of string` |
| **Required** | Yes               |

|                      | Array restrictions |
| -------------------- | ------------------ |
| **Min items**        | 1                  |
| **Max items**        | N/A                |
| **Items unicity**    | False              |
| **Additional items** | False              |
| **Tuple validation** | See below          |

| Each item of this array must be                                          | Description |
| ------------------------------------------------------------------------ | ----------- |
| [path items](#oneOf_i2_oneOf_i1_oneOf_i16_result_edits_items_path_items) | -           |

###### <a id="autogenerated_heading_170"></a>3.2.17.2.4.1.2.1. root > oneOf > item 2 > oneOf > item 1 > oneOf > item 16 > result > edits > edits items > path > path items

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i16_result_edits_items_entry"></a>3.2.17.2.4.1.3. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 16 > result > edits > edits items > entry</strong>  

</summary>
<blockquote>

**Title:** parameters

|                           |                                                                                                                      |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| **Type**                  | `object`                                                                                                             |
| **Required**              | Yes                                                                                                                  |
| **Additional properties** | Any type allowed                                                                                                     |
| **Same definition as**    | [configuration](#oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_configuration) |

**Description:** The parameter tree the editor reads and writes: sections of entries in deal.II's full JSON form, every value a string. deal.II alias entries and its compressed `Short` JSON form are outside this tree.

</blockquote>
</details>

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i16_result_notes"></a>3.2.17.2.5. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 16 > result > notes</strong>  

</summary>
<blockquote>

|              |                   |
| ------------ | ----------------- |
| **Type**     | `array of string` |
| **Required** | No                |

|                      | Array restrictions |
| -------------------- | ------------------ |
| **Min items**        | N/A                |
| **Max items**        | N/A                |
| **Items unicity**    | False              |
| **Additional items** | False              |
| **Tuple validation** | See below          |

| Each item of this array must be                                | Description |
| -------------------------------------------------------------- | ----------- |
| [notes items](#oneOf_i2_oneOf_i1_oneOf_i16_result_notes_items) | -           |

###### <a id="autogenerated_heading_171"></a>3.2.17.2.5.1. root > oneOf > item 2 > oneOf > item 1 > oneOf > item 16 > result > notes > notes items

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i16_result_inputs"></a>3.2.17.2.6. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 16 > result > inputs</strong>  

</summary>
<blockquote>

|              |                   |
| ------------ | ----------------- |
| **Type**     | `array of string` |
| **Required** | No                |

|                      | Array restrictions |
| -------------------- | ------------------ |
| **Min items**        | N/A                |
| **Max items**        | N/A                |
| **Items unicity**    | False              |
| **Additional items** | False              |
| **Tuple validation** | See below          |

| Each item of this array must be                                  | Description |
| ---------------------------------------------------------------- | ----------- |
| [inputs items](#oneOf_i2_oneOf_i1_oneOf_i16_result_inputs_items) | -           |

###### <a id="autogenerated_heading_172"></a>3.2.17.2.6.1. root > oneOf > item 2 > oneOf > item 1 > oneOf > item 16 > result > inputs > inputs items

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i16_result_outputs"></a>3.2.17.2.7. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 16 > result > outputs</strong>  

</summary>
<blockquote>

|              |                   |
| ------------ | ----------------- |
| **Type**     | `array of string` |
| **Required** | No                |

|                      | Array restrictions |
| -------------------- | ------------------ |
| **Min items**        | N/A                |
| **Max items**        | N/A                |
| **Items unicity**    | False              |
| **Additional items** | False              |
| **Tuple validation** | See below          |

| Each item of this array must be                                    | Description |
| ------------------------------------------------------------------ | ----------- |
| [outputs items](#oneOf_i2_oneOf_i1_oneOf_i16_result_outputs_items) | -           |

###### <a id="autogenerated_heading_173"></a>3.2.17.2.7.1. root > oneOf > item 2 > oneOf > item 1 > oneOf > item 16 > result > outputs > outputs items

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

</blockquote>
</details>

</blockquote>
</details>

</blockquote>
<blockquote>

#### <a id="oneOf_i2_oneOf_i1_oneOf_i17"></a>3.2.18. Property `root > oneOf > item 2 > oneOf > item 1 > oneOf > item 17`

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i17_operation"></a>3.2.18.1. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 17 > operation</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | No      |

Specific value: `"export_run_bash"`

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i17_result"></a>3.2.18.2. [Optional] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 17 > result</strong>  

</summary>
<blockquote>

|                           |             |
| ------------------------- | ----------- |
| **Type**                  | `object`    |
| **Required**              | No          |
| **Additional properties** | Not allowed |

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i17_result_run_id"></a>3.2.18.2.1. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 17 > result > run_id</strong>  

</summary>
<blockquote>

|                        |                                    |
| ---------------------- | ---------------------------------- |
| **Type**               | `string`                           |
| **Required**           | Yes                                |
| **Same definition as** | [run_id](#oneOf_i0_request_run_id) |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_oneOf_i1_oneOf_i17_result_script"></a>3.2.18.2.2. [Required] Property root > oneOf > item 2 > oneOf > item 1 > oneOf > item 17 > result > script</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | Yes      |

**Description:** Bash replay of a successful run. Review before executing.

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

</blockquote>
</details>

</blockquote>

</blockquote>#### <a id="autogenerated_heading_174"></a>3.2.19. Must **not** be

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

##### <a id="autogenerated_heading_175"></a>3.2.19.1. The following properties are required
* error

#### <a id="autogenerated_heading_176"></a>3.2.20. The following properties are required
* operation
* result

</blockquote>

</blockquote>

### <a id="autogenerated_heading_177"></a>3.3. If (error = null)

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

<details>
<summary>
<strong> <a id="oneOf_i2_then_operation"></a>3.3.1. [Required] Property root > oneOf > item 2 > then > operation</strong>  

</summary>
<blockquote>

|              |                    |
| ------------ | ------------------ |
| **Type**     | `enum (of string)` |
| **Required** | Yes                |

Must be one of:
* "validate"
* "submit"

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_version"></a>3.4. [Required] Property root > oneOf > item 2 > version</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | Yes     |

Specific value: `1`

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_operation"></a>3.5. [Optional] Property root > oneOf > item 2 > operation</strong>  

</summary>
<blockquote>

|                        |                                          |
| ---------------------- | ---------------------------------------- |
| **Type**               | `enum (of string)`                       |
| **Required**           | No                                       |
| **Same definition as** | [operation](#oneOf_i0_request_operation) |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_result"></a>3.6. [Optional] Property root > oneOf > item 2 > result</strong>  

</summary>
<blockquote>

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_error"></a>3.7. [Optional] Property root > oneOf > item 2 > error</strong>  

</summary>
<blockquote>

|                           |               |
| ------------------------- | ------------- |
| **Type**                  | `object`      |
| **Required**              | No            |
| **Additional properties** | Not allowed   |
| **Defined in**            | #/$defs/error |

#### <a id="autogenerated_heading_178"></a>3.7.1. If (code = "partial_execution_available")

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

##### <a id="autogenerated_heading_179"></a>3.7.1.1. The following properties are required
* partial

#### <a id="autogenerated_heading_180"></a>3.7.2. Else (i.e.  code != "partial_execution_available")

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `combining`      |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

##### <a id="autogenerated_heading_181"></a>3.7.2.1. Must **not** be

|                           |                  |
| ------------------------- | ---------------- |
| **Type**                  | `object`         |
| **Required**              | No               |
| **Additional properties** | Any type allowed |

###### <a id="autogenerated_heading_182"></a>3.7.2.1.1. The following properties are required
* partial

<details>
<summary>
<strong> <a id="oneOf_i2_error_code"></a>3.7.3. [Required] Property root > oneOf > item 2 > error > code</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | Yes      |

**Description:** Machine-readable diagnostic identifier.

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_error_message"></a>3.7.4. [Required] Property root > oneOf > item 2 > error > message</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | Yes      |

**Description:** Backend explanation for the user.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_error_partial"></a>3.7.5. [Optional] Property root > oneOf > item 2 > error > partial</strong>  

</summary>
<blockquote>

|                           |             |
| ------------------------- | ----------- |
| **Type**                  | `object`    |
| **Required**              | No          |
| **Additional properties** | Not allowed |

<details>
<summary>
<strong> <a id="oneOf_i2_error_partial_token"></a>3.7.5.1. [Required] Property root > oneOf > item 2 > error > partial > token</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | Yes      |

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_error_partial_unavailable"></a>3.7.5.2. [Required] Property root > oneOf > item 2 > error > partial > unavailable</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `array` |
| **Required** | Yes     |

|                      | Array restrictions |
| -------------------- | ------------------ |
| **Min items**        | 1                  |
| **Max items**        | N/A                |
| **Items unicity**    | True               |
| **Additional items** | False              |
| **Tuple validation** | See below          |

| Each item of this array must be                       | Description |
| ----------------------------------------------------- | ----------- |
| [nodePath](#oneOf_i2_error_partial_unavailable_items) | -           |

###### <a id="autogenerated_heading_183"></a>3.7.5.2.1. root > oneOf > item 2 > error > partial > unavailable > nodePath

|                        |                                          |
| ---------------------- | ---------------------------------------- |
| **Type**               | `array of string`                        |
| **Required**           | No                                       |
| **Same definition as** | [node_path](#oneOf_i0_request_node_path) |

</blockquote>
</details>

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_error_run_id"></a>3.7.6. [Optional] Property root > oneOf > item 2 > error > run_id</strong>  

</summary>
<blockquote>

|                        |                                    |
| ---------------------- | ---------------------------------- |
| **Type**               | `string`                           |
| **Required**           | No                                 |
| **Same definition as** | [run_id](#oneOf_i0_request_run_id) |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_error_qualified_id"></a>3.7.7. [Optional] Property root > oneOf > item 2 > error > qualified_id</strong>  

</summary>
<blockquote>

|                        |                                                                                                     |
| ---------------------- | --------------------------------------------------------------------------------------------------- |
| **Type**               | `string`                                                                                            |
| **Required**           | No                                                                                                  |
| **Same definition as** | [qualified_id](#oneOf_i0_request_network_anyOf_i1_workflow_nodes_additionalProperties_qualified_id) |

**Description:** Node implicated by the diagnostic, when the backend can attribute the failure to a node in the workflow.

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i2_error_node_path"></a>3.7.8. [Optional] Property root > oneOf > item 2 > error > node_path</strong>  

</summary>
<blockquote>

|                        |                                          |
| ---------------------- | ---------------------------------------- |
| **Type**               | `array of string`                        |
| **Required**           | No                                       |
| **Same definition as** | [node_path](#oneOf_i0_request_node_path) |

</blockquote>
</details>

</blockquote>
</details>

</blockquote>
<blockquote>

## <a id="oneOf_i3"></a>4. Property `root > oneOf > registryProgress`

|                           |                          |
| ------------------------- | ------------------------ |
| **Type**                  | `object`                 |
| **Required**              | No                       |
| **Additional properties** | Not allowed              |
| **Defined in**            | #/$defs/registryProgress |

<details>
<summary>
<strong> <a id="oneOf_i3_version"></a>4.1. [Required] Property root > oneOf > item 3 > version</strong>  

</summary>
<blockquote>

|              |         |
| ------------ | ------- |
| **Type**     | `const` |
| **Required** | Yes     |

Specific value: `1`

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i3_backend"></a>4.2. [Required] Property root > oneOf > item 3 > backend</strong>  

</summary>
<blockquote>

|                           |                                           |
| ------------------------- | ----------------------------------------- |
| **Type**                  | `object`                                  |
| **Required**              | Yes                                       |
| **Additional properties** | Any type allowed                          |
| **Defined in**            | common.schema.json#/$defs/backendIdentity |

**Description:** Names a backend and its plugins independently of installation paths.

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_backend_id"></a>4.2.1. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document > backend > id</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | Yes      |

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_backend_plugin"></a>4.2.2. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document > backend > plugin</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

| Restrictions                      |                                                                                                                   |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| **Must match regular expression** | ```^[A-Za-z0-9][A-Za-z0-9_.-]*$``` [Test](https://regex101.com/?regex=%5E%5BA-Za-z0-9%5D%5BA-Za-z0-9_.-%5D%2A%24) |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_backend_version"></a>4.2.3. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document > backend > version</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

**Description:** Backend implementation version.

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_backend_plugins"></a>4.2.4. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document > backend > plugins</strong>  

</summary>
<blockquote>

|              |                   |
| ------------ | ----------------- |
| **Type**     | `array of object` |
| **Required** | No                |

|                      | Array restrictions |
| -------------------- | ------------------ |
| **Min items**        | N/A                |
| **Max items**        | N/A                |
| **Items unicity**    | False              |
| **Additional items** | False              |
| **Tuple validation** | See below          |

| Each item of this array must be                                                                                              | Description |
| ---------------------------------------------------------------------------------------------------------------------------- | ----------- |
| [plugins items](#oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_backend_plugins_items) | -           |

##### <a id="autogenerated_heading_184"></a>4.2.4.1. root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document > backend > plugins > plugins items

|                           |             |
| ------------------------- | ----------- |
| **Type**                  | `object`    |
| **Required**              | No          |
| **Additional properties** | Not allowed |

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_backend_plugins_items_id"></a>4.2.4.1.1. [Required] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document > backend > plugins > plugins items > id</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | Yes      |

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i0_request_network_anyOf_i0_extensions_linked_workflow_profiles_items_document_backend_plugins_items_version"></a>4.2.4.1.2. [Optional] Property root > oneOf > item 0 > request > network > anyOf > Saved workflow v1 > extensions > linked_workflow_profiles > linked_workflow_profiles items > document > backend > plugins > plugins items > version</strong>  

</summary>
<blockquote>

|              |          |
| ------------ | -------- |
| **Type**     | `string` |
| **Required** | No       |

| Restrictions   |   |
| -------------- | - |
| **Min length** | 1 |

</blockquote>
</details>

</blockquote>
</details>

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i3_completed"></a>4.3. [Required] Property root > oneOf > item 3 > completed</strong>  

</summary>
<blockquote>

|              |           |
| ------------ | --------- |
| **Type**     | `integer` |
| **Required** | Yes       |

**Description:** Cumulative discovery work completed, in backend-defined units.

| Restrictions |        |
| ------------ | ------ |
| **Minimum**  | &ge; 0 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i3_total"></a>4.4. [Required] Property root > oneOf > item 3 > total</strong>  

</summary>
<blockquote>

|              |           |
| ------------ | --------- |
| **Type**     | `integer` |
| **Required** | Yes       |

**Description:** Total discovery work in the same units as completed.

| Restrictions |        |
| ------------ | ------ |
| **Minimum**  | &ge; 0 |

</blockquote>
</details>

<details>
<summary>
<strong> <a id="oneOf_i3_nodes"></a>4.5. [Required] Property root > oneOf > item 3 > nodes</strong>  

</summary>
<blockquote>

|                           |                                                                                             |
| ------------------------- | ------------------------------------------------------------------------------------------- |
| **Type**                  | `object`                                                                                    |
| **Required**              | Yes                                                                                         |
| **Additional properties** | [Each additional property must conform to the schema](#oneOf_i3_nodes_additionalProperties) |

<details>
<summary>
<strong> <a id="oneOf_i3_nodes_additionalProperties"></a>4.5.1. Property root > oneOf > item 3 > nodes > definition</strong>  

</summary>
<blockquote>

|                           |                                                                                                                   |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| **Type**                  | `combining`                                                                                                       |
| **Required**              | No                                                                                                                |
| **Additional properties** | Not allowed                                                                                                       |
| **Same definition as**    | [oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties](#oneOf_i2_oneOf_i1_oneOf_i0_result_additionalProperties) |

</blockquote>
</details>

</blockquote>
</details>

</blockquote>

</blockquote>

----------------------------------------------------------------------------------------------------------------------------
Generated using [json-schema-for-humans](https://github.com/coveooss/json-schema-for-humans)